import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, extname, join, normalize } from "node:path";
import { TOOLS, chainTape, handleAgentHttp, listPrints, markets } from "../../mcp/tools.mjs";
import { runAgentTurn } from "./agent-engine.mjs";
import { modelStatus, runModelTurn } from "./model-engine.mjs";
import { getAlwaysOnResearch } from "./research-service.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(HERE, "public");
const REPO_PUBLIC = join(HERE, "..", "..", "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

let marketCache = { ts: 0, payload: null };

async function getMarketsPayload() {
  const now = Date.now();
  if (marketCache.payload && now - marketCache.ts < (marketCache.ttlMs || 15_000)) return marketCache.payload;
  const book = markets();
  const [tapeRes, printsRes] = await Promise.allSettled([chainTape(), listPrints()]);
  const tape = tapeRes.status === "fulfilled" ? tapeRes.value : { ok: false, rows: [] };
  let hasSol = (tape.rows || []).some((r) => String(r.symbol || "").toUpperCase() === "SOL" && (r.usd ?? r.price) > 0);
  if (!hasSol) {
    const solMint = "So11111111111111111111111111111111111111112";
    const urls = [
      "https://lite-api.jup.ag/price/v3?ids=" + solMint,
      "https://api.jup.ag/price/v3?ids=" + solMint,
    ];
    for (const url of urls) {
      try {
        const solRes = await fetch(url, {
          headers: { accept: "application/json", "user-agent": "Senda/1.0 (no custody)" },
          signal: AbortSignal.timeout(5000),
        });
        if (!solRes.ok) continue;
        const j = await solRes.json();
        const row = j?.[solMint];
        if (row && Number(row.usdPrice) > 0) {
          tape.rows = [
            {
              id: "solana:SOL",
              lane: "solana",
              venue: "Jupiter",
              symbol: "SOL",
              name: "Solana",
              usd: Number(row.usdPrice),
              change24h: row.priceChange24h != null ? Number(row.priceChange24h) / 100 : null,
              mint: solMint,
              sign: "jupiter",
            },
            ...(tape.rows || []),
          ];
          tape.ok = true;
          hasSol = true;
          break;
        }
      } catch {
        // try next Jupiter endpoint; keep honest unavailable if all unreachable
      }
    }
  }
  const prints = printsRes.status === "fulfilled" ? printsRes.value : [];
  const payload = {
    updatedAt: new Date(now).toISOString(),
    book,
    tape,
    prints,
  };
  marketCache = { ts: now, ttlMs: hasSol ? 15_000 : 2_000, payload };
  return payload;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...extraHeaders,
  });
  res.end(body);
}

async function readBody(req, maxBytes = 256_000) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error("Request body too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function serveStatic(res, baseDir, relPath) {
  const safe = normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = join(baseDir, safe);
  if (!full.startsWith(baseDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return true;
  }
  try {
    const data = await readFile(full);
    const ext = extname(full).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=300",
    });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

export function createAppServer() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      const path = url.pathname;
      const method = (req.method || "GET").toUpperCase();

      if (path === "/api/health" && method === "GET") {
        return sendJson(res, 200, {
          ok: true,
          app: "senda-agent",
          mode: "paper_and_quote_only",
          custody: false,
          sign: false,
          toolCount: TOOLS.length,
          timestamp: new Date().toISOString(),
        });
      }

      if (path === "/api/agent") {
        const raw = method === "POST" ? await readBody(req) : "";
        const out = await handleAgentHttp(method, raw);
        res.writeHead(out.status, out.headers);
        res.end(out.body);
        return;
      }

      if (path === "/api/markets" && method === "GET") {
        const payload = await getMarketsPayload();
        return sendJson(res, 200, payload);
      }

      if (path === "/api/research" && method === "GET") {
        const q = url.searchParams.get("q") || "";
        const payload = await getAlwaysOnResearch(q);
        return sendJson(res, 200, payload);
      }

      if (path === "/api/model" && method === "GET") {
        return sendJson(res, 200, { ok: true, ...modelStatus() });
      }

      if (path === "/api/chat" && method === "POST") {
        const raw = await readBody(req);
        let parsed = {};
        try {
          parsed = JSON.parse(raw || "{}");
        } catch {
          return sendJson(res, 400, { ok: false, error: "Invalid JSON body." });
        }
        const message = typeof parsed.message === "string" ? parsed.message : "";
        const context = parsed.context && typeof parsed.context === "object" ? parsed.context : {};
        const status = modelStatus();
        // Slash commands always run through the deterministic command router.
        // Natural-language messages go to the model when it is connected.
        if (status.connected && message.trim() && !message.trim().startsWith("/")) {
          const modelResult = await runModelTurn(message, context);
          if (modelResult) return sendJson(res, 200, { ok: true, ...modelResult, model: { ...status } });
        }
        const result = await runAgentTurn(message, context);
        return sendJson(res, 200, {
          ok: true,
          ...result,
          engine: "command_router",
          model: { ...status },
        });
      }

      if (method === "GET") {
        if (path.startsWith("/logos/") || path === "/sol.svg" || path === "/favicon.svg") {
          const hit = await serveStatic(res, REPO_PUBLIC, path.slice(1));
          if (hit) return;
        }
        const target = path === "/" ? "index.html" : path.slice(1);
        const hit = await serveStatic(res, PUBLIC_DIR, target);
        if (hit) return;
      }

      sendJson(res, 404, { ok: false, error: "Not found" });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : "Server error" });
    }
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  // Port: SENDA_AGENT_PORT wins, then the host platform's PORT, then 4173.
  const port = Number(process.env.SENDA_AGENT_PORT || process.env.PORT || 4173);
  // Host: explicit SENDA_AGENT_HOST wins. When a platform supplies PORT (hosted),
  // bind all interfaces so the platform router can reach it. Local default stays loopback.
  const hosted = Boolean(process.env.PORT) || process.env.SENDA_AGENT_HOSTED === "true";
  const host = process.env.SENDA_AGENT_HOST || (hosted ? "0.0.0.0" : "127.0.0.1");
  const server = createAppServer();
  server.listen(port, host, () => {
    console.log("Senda Standalone Agent Desk listening on http://" + host + ":" + port);
  });
}
