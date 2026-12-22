import { mkdir, cp, rm, readFile, writeFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

// Produces a self-contained output that keeps the repository layout, so the
// app's imports of ../../mcp/tools.mjs and the MCP's imports of ../src/lib/*
// resolve unchanged. The shared MCP and src/lib files are copied byte-for-byte;
// nothing in them is modified.
const root = dirname(fileURLToPath(import.meta.url));
const repo = join(root, "..", "..");
const outDir = join(root, "dist");
const appOut = join(outDir, "apps", "senda-agent");

const APP_FILES = ["server.mjs", "agent-engine.mjs", "model-engine.mjs", "research-service.mjs"];
const MCP_FILES = ["tools.mjs"];
// Native post-quantum / Solana v2 module used by the MCP post_quantum_spec tool.
const SRC_LIB_PQ_FILES = ["address.mjs", "edgenet-params.mjs", "index.mjs", "spec.mjs", "tx-id.mjs", "v2-wire.mjs"];
const SRC_LIB_FILES = ["chain-tape-map.mjs", "clearing-posture.mjs", "gift-link.mjs", "jup-fill.mjs", "trade-book.mjs"];
const REPO_PUBLIC_FILES = ["sol.svg", "favicon.svg"];
const REPO_LOGOS = ["anduril.png", "anthropic.png", "figureai.png", "kalshi.png", "neuralink.png", "openai.png", "polymarket.png", "spacex.png", "xai.png"];

async function copy(from, to) {
  await mkdir(dirname(to), { recursive: true });
  await cp(from, to, { recursive: true });
}

await rm(outDir, { recursive: true, force: true });
await mkdir(appOut, { recursive: true });

await copy(join(root, "public"), join(appOut, "public"));
for (const f of APP_FILES) await copy(join(root, f), join(appOut, f));
for (const f of MCP_FILES) await copy(join(repo, "mcp", f), join(outDir, "mcp", f));
for (const f of SRC_LIB_FILES) await copy(join(repo, "src", "lib", f), join(outDir, "src", "lib", f));
for (const f of SRC_LIB_PQ_FILES) await copy(join(repo, "src", "lib", "post-quantum", f), join(outDir, "src", "lib", "post-quantum", f));
for (const f of REPO_PUBLIC_FILES) await copy(join(repo, "public", f), join(outDir, "public", f));
for (const f of REPO_LOGOS) await copy(join(repo, "public", "logos", f), join(outDir, "public", "logos", f));

// Verify every relative import inside the output resolves to a copied file.
async function verifyImports(dir, file) {
  const src = await readFile(join(dir, file), "utf8");
  for (const m of src.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
    const target = join(dir, dirname(file), m[1]);
    try {
      await stat(target);
    } catch {
      throw new Error("Missing dependency in build output: " + file + " -> " + m[1]);
    }
  }
}
for (const f of APP_FILES) await verifyImports(appOut, f);
for (const f of MCP_FILES) await verifyImports(join(outDir, "mcp"), f);
for (const f of SRC_LIB_FILES) await verifyImports(join(outDir, "src", "lib"), f);
for (const f of SRC_LIB_PQ_FILES) await verifyImports(join(outDir, "src", "lib", "post-quantum"), f);

const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
await writeFile(
  join(outDir, "package.json"),
  JSON.stringify(
    {
      name: "@senda/agent-app-standalone",
      version: pkg.version,
      private: true,
      type: "module",
      description: "Self-contained Senda Agent app. No dependencies; requires Node 20+.",
      engines: { node: ">=20" },
      scripts: { start: "node apps/senda-agent/server.mjs" },
    },
    null,
    2,
  ) + "\n",
);
await writeFile(
  join(appOut, "package.json"),
  JSON.stringify({ name: "@senda/agent-app", private: true, type: "module", scripts: { start: "node server.mjs" } }, null, 2) + "\n",
);
await writeFile(
  join(outDir, "README.md"),
  [
    "# Senda Agent — standalone build",
    "",
    "Self-contained output. No npm install is needed (Node 20+ only).",
    "",
    "    npm start            # or: node apps/senda-agent/server.mjs",
    "",
    "- Local: binds 127.0.0.1:4173.",
    "- Hosted: when the platform sets PORT, binds 0.0.0.0 on that port. SENDA_AGENT_PORT and SENDA_AGENT_HOST override.",
    "- Optional AI model: set SENDA_AGENT_AI_ENABLED=true, SENDA_AI_API_KEY (server-side secret), and optionally SENDA_AI_MODEL (default gpt-4.1-mini).",
    "",
  ].join("\n"),
);

console.log("Built self-contained @senda/agent-app into", outDir);
