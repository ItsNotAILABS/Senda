/** Harness store. An agent can reserve a budget. It cannot sign. */

import { HARNESS_MAX_IMPACT, HARNESS_QUOTE_IMPACT, HARNESS_THIN_REFUSE, HARNESS_THIN_WARN, PLAN_DIP_PCT, PLAN_MOMENTUM_HI, PLAN_MOMENTUM_LO } from "@/lib/desk-protocol";
import { getSql } from "@/lib/db";
import { SEED_STRATEGIES, agentNames, clipLeft, parseRule, type StrategyCard, type StrategyRule } from "@/lib/agent-catalog";
import { readRoutes } from "@/lib/mesie-route";
import { shortBook } from "@/lib/short-market";
import { evaluateMatrix, matrixClears } from "@/lib/matrix-engine";
import { readBook } from "@/lib/tx-tape";
import { feeOn, launchScore, refuseLaunch, type Launch } from "@/lib/launch-gate";
import { poolMatrixBars } from "@/lib/print-bars";
import { receipt, scorePaths } from "@/lib/matdaemon";
import { SENDA_API, sendaCall } from "@/lib/senda-api.server";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export class HarnessError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type MissionRow = {
  id: string;
  strategy_id: string;
  bankroll_usd: number;
  aim_usd: number;
  spent_usd: number;
  day: string;
  day_spent: number;
  status: string;
};

async function sha256(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function harnessId(token: string): Promise<string> {
  if (!token) throw new HarnessError(401, "Send the harness token.");
  const sql = await getSql();
  const rows = await sql.query<{ id: string; revoked_at: string | null }>(
    "SELECT id, revoked_at FROM agent_harness WHERE token_hash = $1",
    [await sha256(token)],
  );
  if (!rows[0]) throw new HarnessError(401, "That key is not recognized. It was rotated or it was never issued.");
  if (rows[0].revoked_at) throw new HarnessError(401, "That key was revoked. Issue another in Settings.");
  await sql.query("UPDATE agent_harness SET last_used_at = now() WHERE id = $1", [rows[0].id]);
  return rows[0].id;
}

function money(n: unknown): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 100) / 100;
}

async function strategyOf(id: string, harness: string): Promise<StrategyCard> {
  const seed = SEED_STRATEGIES.find((row) => row.id === id);
  if (seed) return seed;
  const sql = await getSql();
  const rows = await sql.query<{ id: string; name: string; category: string; thesis: string; rule_json: string; executable: boolean }>(
    "SELECT id, name, category, thesis, rule_json, executable FROM agent_strategy WHERE id = $1 AND harness_id = $2",
    [id, harness],
  );
  const row = rows[0];
  if (!row) throw new HarnessError(404, "No strategy with that id.");
  const rule = parseRule(JSON.parse(row.rule_json)) ?? { kind: "note" as const, side: "buy" as const, symbols: [] };
  return { id: row.id, name: row.name, category: row.category, thesis: row.thesis, rule, executable: Boolean(row.executable) };
}

async function poolUsd(mint: string): Promise<number> {
  try {
    const res = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`, {
      headers: { accept: "application/json", "user-agent": "Senda" },
      signal: AbortSignal.timeout(8_000),
    });
    const body = (await res.json()) as { id?: string; liquidity?: number }[];
    const hit = (Array.isArray(body) ? body : []).find((row) => row.id === mint);
    return Number(hit?.liquidity) || 0;
  } catch {
    return 0;
  }
}

async function quotePair(mint: string, usd: number, decimals: number, side: "buy" | "sell") {
  let amount = Math.round(usd * 1_000_000);
  let input = USDC;
  let output = mint;
  if (side === "sell") {
    const priced = await fetch(`https://lite-api.jup.ag/price/v3?ids=${mint}`, { headers: { accept: "application/json" } });
    const book = (await priced.json()) as Record<string, { usdPrice?: number }>;
    const px = Number(book[mint]?.usdPrice);
    if (!(px > 0)) throw new HarnessError(502, "No live price. Nothing was queued.");
    amount = Math.max(1, Math.round((usd / px) * 10 ** decimals));
    input = mint;
    output = USDC;
  }
  const lanes = [true, false];
  const settled = await Promise.all(
    lanes.map(async (direct) => {
      const started = Date.now();
      const lane = direct ? "&onlyDirectRoutes=true" : "&restrictIntermediateTokens=true";
      const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${input}&outputMint=${output}&amount=${amount}&slippageBps=50${lane}`;
      try {
        const res = await fetch(url, { headers: { accept: "application/json" } });
        const body = (await res.json()) as { outAmount?: string; priceImpactPct?: string; routePlan?: { swapInfo?: { label?: string } }[] };
        if (!res.ok || !body.outAmount) return null;
        const rawImpact = Math.abs(Number(body.priceImpactPct ?? 0));
        const impact = rawImpact > 1 ? rawImpact / 100 : rawImpact;
        const outDecimals = side === "sell" ? 6 : decimals;
        return {
          out: Number(body.outAmount),
          impact,
          ms: Date.now() - started,
          outUi: Number(body.outAmount) / 10 ** outDecimals,
          route: (body.routePlan ?? []).map((p) => p.swapInfo?.label).filter(Boolean).join(" → ") || (direct ? "direct" : "Jupiter"),
          direct,
        };
      } catch {
        return null;
      }
    }),
  );
  const ok = settled.filter((row): row is NonNullable<typeof row> => !!row && row.impact <= HARNESS_QUOTE_IMPACT);
  if (!ok.length) throw new HarnessError(502, `Jupiter did not quote that name inside a ${HARNESS_QUOTE_IMPACT * 100}% impact cap.`);
  const read = readRoutes(ok.map((row) => ({ out: row.out, impact: row.impact, ms: row.ms })));
  const alive = ok.filter((_, i) => read.keep[i]);
  const started = Date.now();
  const ranked = scorePaths(alive.map((row, i) => ({ id: String(i), out: row.out, impact: row.impact, liquidity: 1 })));
  const ticket = receipt("scorePaths", started, alive.length);
  const pick = alive[Number(ranked[0]?.id ?? 0)] ?? alive[0];
  return { ...pick, rank: ranked[0]?.score ?? 0, rankMs: ticket.ms, coherence: read.coherence, cosine: read.cosine, logDistance: read.logDistance, resonance: read.resonance[ok.indexOf(pick)] ?? 0 };
}

type LiveToken = {
  id?: string;
  usdPrice?: number;
  liquidity?: number;
  stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number };
};

const moveCache = new Map<string, { at: number; price: number; change: number | null }>();

async function dayMove(mint: string): Promise<{ price: number; change: number | null }> {
  const hit = moveCache.get(mint);
  if (hit && Date.now() - hit.at < 30_000) return hit;
  const res = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`, {
    headers: { accept: "application/json", "user-agent": "Senda" },
    signal: AbortSignal.timeout(12_000),
  });
  const body = (await res.json()) as LiveToken[];
  const row = (Array.isArray(body) ? body : []).find((item) => item.id === mint);
  const change = Number(row?.stats24h?.priceChange);
  const next = { at: Date.now(), price: Number(row?.usdPrice) || 0, change: Number.isFinite(change) ? change : null };
  moveCache.set(mint, next);
  return next;
}

async function matchStep(rule: StrategyRule, symbol: string, mint: string) {
  for (const step of rule.steps || []) {
    if (step.symbols.length && !step.symbols.includes(symbol)) continue;
    if (step.kind === "clip" || step.kind === "coherence") return step;
    const live = await dayMove(mint);
    const change = live.change;
    if (change == null) continue;
    if (step.kind === "dip" && change <= PLAN_DIP_PCT) return step;
    if (step.kind === "momentum" && change >= PLAN_MOMENTUM_LO && change <= PLAN_MOMENTUM_HI) return step;
  }
  return null;
}

async function discoverRows(limit: number) {
  const urls = [
    "https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=100",
    "https://lite-api.jup.ag/tokens/v2/toptrending/24h?limit=100",
  ];
  const pages = await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Senda" }, signal: AbortSignal.timeout(12_000) });
        if (!res.ok) return [] as LiveToken[];
        const body = (await res.json()) as unknown;
        return Array.isArray(body) ? (body as LiveToken[]) : [];
      } catch {
        return [] as LiveToken[];
      }
    }),
  );
  const byMint = new Map(agentNames().filter((row) => row.trade && row.mint).map((row) => [row.mint, row]));
  const seen = new Set<string>();
  const rows = [];
  for (const raw of pages.flat()) {
    if (!raw.id || seen.has(raw.id)) continue;
    const name = byMint.get(raw.id);
    if (!name) continue;
    seen.add(raw.id);
    const change = Number(raw.stats24h?.priceChange);
    rows.push({
      symbol: name.symbol,
      name: name.name,
      mint: name.mint,
      lane: name.lane,
      price: Number(raw.usdPrice) || 0,
      change: Number.isFinite(change) ? change : null,
      liquidity: Number(raw.liquidity) || 0,
      volume: (Number(raw.stats24h?.buyVolume) || 0) + (Number(raw.stats24h?.sellVolume) || 0),
      short: shortBook(name.symbol)?.label ?? null,
    });
  }
  const majors = ["SOL", "ETH", "BTC", "XRP", "JUP", "BONK", "WIF", "DOGE"];
  const missing = agentNames().filter((row) => row.trade && majors.includes(row.symbol) && !seen.has(row.mint));
  const extra = await Promise.all(missing.map(async (name) => ({ name, live: await dayMove(name.mint).catch(() => ({ price: 0, change: null as number | null })) })));
  for (const { name, live } of extra) {
    if (!(live.price > 0)) continue;
    rows.push({
      symbol: name.symbol,
      name: name.name,
      mint: name.mint,
      lane: name.lane,
      price: live.price,
      change: live.change,
      liquidity: 0,
      volume: 0,
      short: shortBook(name.symbol)?.label ?? null,
    });
  }
  rows.sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0));
  return rows.slice(0, limit);
}

type RawLaunch = {
  id?: string;
  symbol?: string;
  name?: string;
  decimals?: number;
  launchpad?: string;
  holderCount?: number;
  createdAt?: string;
  organicScore?: number;
  liquidity?: number;
  usdPrice?: number;
  audit?: { mintAuthorityDisabled?: boolean; freezeAuthorityDisabled?: boolean; devMints?: number };
};

function asLaunch(raw: RawLaunch): Launch | null {
  if (!raw.id || !raw.symbol) return null;
  return {
    mint: raw.id,
    symbol: String(raw.symbol).toUpperCase().slice(0, 16),
    name: String(raw.name || raw.symbol).slice(0, 48),
    decimals: Number.isFinite(Number(raw.decimals)) ? Number(raw.decimals) : 6,
    launchpad: raw.launchpad || "unknown",
    holders: Number(raw.holderCount) || 0,
    createdAt: raw.createdAt || new Date().toISOString(),
    organic: Number(raw.organicScore) || 0,
    liquidity: Number(raw.liquidity) || 0,
    price: Number(raw.usdPrice) || 0,
    mintOff: raw.audit?.mintAuthorityDisabled === true,
    freezeOff: raw.audit?.freezeAuthorityDisabled === true,
    devMints: Number.isFinite(Number(raw.audit?.devMints)) ? Number(raw.audit?.devMints) : null,
  };
}

async function fetchLaunch(mint: string): Promise<Launch> {
  const res = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`, {
    headers: { accept: "application/json", "user-agent": "Senda" },
    signal: AbortSignal.timeout(12_000),
  });
  const body = (await res.json()) as RawLaunch[];
  const row = asLaunch((Array.isArray(body) ? body : []).find((item) => item.id === mint) || {});
  if (!row) throw new HarnessError(404, "Jupiter does not list that mint.");
  return row;
}

async function recentLaunches(limit: number) {
  const res = await fetch(`https://lite-api.jup.ag/tokens/v2/recent?limit=${limit}`, {
    headers: { accept: "application/json", "user-agent": "Senda" },
    signal: AbortSignal.timeout(12_000),
  });
  const body = (await res.json()) as RawLaunch[];
  return (Array.isArray(body) ? body : []).map(asLaunch).filter((row): row is Launch => !!row).map((row) => {
    const scored = launchScore(row);
    return { ...row, score: scored.score, scoreMs: scored.ms, refused: scored.refused, fee: feeOn(1) };
  });
}

export async function harnessCall(method: string, token: string, params: Record<string, unknown>) {
  if (method === "open_harness") {
    const owner = typeof params.owner === "string" ? params.owner.slice(0, 64) : "";
    const previous = typeof params.previous === "string" ? params.previous.trim() : "";
    const sql = await getSql();
    const bearer = `snd_${crypto.randomUUID().replace(/-/g, "")}${crypto.randomUUID().replace(/-/g, "")}`;
    const hash = await sha256(bearer);
    const name = typeof params.name === "string" ? params.name.trim().slice(0, 24) : "";
    const prefix = bearer.slice(0, 12);
    if (previous.startsWith("snd_")) {
      const old = await sha256(previous);
      const hit = await sql.query<{ id: string }>("SELECT id FROM agent_harness WHERE token_hash = $1 AND revoked_at IS NULL", [old]);
      if (!hit[0]) throw new HarnessError(401, "That key is not live. Issue a new one from Settings.");
      await sql.query(
        "UPDATE agent_harness SET token_hash = $1, prefix = $2, rotated_at = now(), owner = CASE WHEN $3 <> '' THEN $3 ELSE owner END, name = CASE WHEN $4 <> '' THEN $4 ELSE name END WHERE id = $5",
        [hash, prefix, owner, name, hit[0].id],
      );
      return {
        harnessId: hit[0].id,
        token: bearer,
        prefix,
        rotated: true,
        note: "The old key is dead. This one is the same harness. It still cannot sign.",
      };
    }
    const id = crypto.randomUUID();
    await sql.query(
      "INSERT INTO agent_harness (id, token_hash, owner, name, prefix) VALUES ($1, $2, $3, $4, $5)",
      [id, hash, owner, name || "Agent", prefix],
    );
    return {
      harnessId: id,
      token: bearer,
      prefix,
      note: "Copy this key once. It can queue. It cannot sign.",
    };
  }

  if (method === "list_faces") {
    const owner = typeof params.owner === "string" ? params.owner.slice(0, 64) : "";
    if (owner.length < 32) return { faces: [] };
    const sql = await getSql();
    const rows = await sql.query<{ id: string; name: string; src: string; href: string }>(
      "SELECT id, name, src, href FROM card_face WHERE owner = $1 ORDER BY created_at DESC LIMIT 12",
      [owner],
    );
    return { faces: rows };
  }

  if (method === "post_face") {
    const src = typeof params.url === "string" ? params.url.trim() : "";
    const name = typeof params.name === "string" ? params.name.trim().slice(0, 24) : "";
    if (!name) throw new HarnessError(400, "Name the face.");
    if (!/^https:\/\/[^\s]+$/i.test(src) || src.length > 400) throw new HarnessError(400, "The face is an https image link.");
    const sql = await getSql();
    const who = await harnessId(token);
    const ownerRow = await sql.query<{ owner: string }>("SELECT owner FROM agent_harness WHERE id = $1", [who]);
    const owner = ownerRow[0]?.owner || "";
    if (owner.length < 32) throw new HarnessError(400, "This key is not tied to a wallet.");
    const href = typeof params.to === "string" && params.to.startsWith("/") ? params.to.slice(0, 80) : "";
    const id = crypto.randomUUID();
    await sql.query("INSERT INTO card_face (id, owner, name, src, href) VALUES ($1, $2, $3, $4, $5)", [id, owner, name, src, href]);
    return { id, name, src, href };
  }

  if (method === "link") {
    const file = typeof params.path === "string" ? params.path : typeof params.q === "string" && params.q.includes(".") ? params.q : "";
    const tok = typeof params.token === "string" ? params.token : typeof params.link === "string" ? params.link : "";
    const { indexOrb, resolveOrb } = await import("@/lib/orb-link");
    try {
      if (params.rebuild === true) {
        const indexed = await indexOrb();
        if (!file.trim() && !tok.trim()) return indexed;
      }
      return await resolveOrb({ path: file, token: tok });
    } catch (error) {
      throw new HarnessError(400, error instanceof Error ? error.message : "Orb links did not answer.");
    }
  }

  const harness = await harnessId(token);
  const sql = await getSql();

  if (method === "list_keys") {
    const who = await sql.query<{ owner: string }>("SELECT owner FROM agent_harness WHERE id = $1", [harness]);
    const owner = who[0]?.owner || "";
    if (owner.length < 32) return { keys: [] };
    const rows = await sql.query<{ id: string; name: string; prefix: string; created_at: string; rotated_at: string | null; last_used_at: string | null; revoked_at: string | null }>(
      "SELECT id, name, prefix, created_at, rotated_at, last_used_at, revoked_at FROM agent_harness WHERE owner = $1 ORDER BY created_at DESC LIMIT 12",
      [owner],
    );
    return {
      keys: rows.map((row) => ({
        id: row.id,
        name: row.name || "Agent",
        prefix: row.prefix,
        created: row.created_at,
        rotated: row.rotated_at,
        used: row.last_used_at,
        revoked: Boolean(row.revoked_at),
      })),
    };
  }

  if (method === "revoke_key") {
    const id = typeof params.id === "string" ? params.id : harness;
    const who = await sql.query<{ owner: string }>("SELECT owner FROM agent_harness WHERE id = $1", [harness]);
    const hit = await sql.query<{ id: string }>(
      "UPDATE agent_harness SET revoked_at = now() WHERE id = $1 AND owner = $2 AND revoked_at IS NULL RETURNING id",
      [id, who[0]?.owner || ""],
    );
    if (!hit[0]) throw new HarnessError(404, "That key is not on this wallet.");
    return { revoked: hit[0].id };
  }

  if (method === "desk") {
    const owner = await sql.query<{ owner: string }>("SELECT owner FROM agent_harness WHERE id = $1", [harness]);
    const queued = await sql.query<{ n: number }>("SELECT count(*)::int AS n FROM agent_intent WHERE harness_id = $1 AND status = 'queued'", [harness]);
    const open = await sql.query<{ n: number }>("SELECT count(*)::int AS n FROM agent_mission WHERE harness_id = $1 AND status = 'open'", [harness]);
    return {
      owner: owner[0]?.owner || "",
      missions: Number(open[0]?.n || 0),
      queued: Number(queued[0]?.n || 0),
      signs: false,
      note: "You queue. The person signs in Senda. You do not get a key. If missions is 0, they have not opened one. list_missions returns the id. quote, then queue_trade. A queue is not a fill.",
    };
  }

  if (method === "list_names") {
    return { names: agentNames() };
  }

  if (method === "list_strategies") {
    const custom = await sql.query<{ id: string; name: string; category: string; thesis: string; rule_json: string; executable: boolean }>(
      "SELECT id, name, category, thesis, rule_json, executable FROM agent_strategy WHERE harness_id = $1 ORDER BY created_at DESC LIMIT 40",
      [harness],
    );
    const added: StrategyCard[] = custom.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      thesis: row.thesis,
      rule: parseRule(JSON.parse(row.rule_json)) ?? { kind: "note", side: "buy", symbols: [] },
      executable: Boolean(row.executable),
    }));
    return { strategies: [...SEED_STRATEGIES, ...added] };
  }

  if (method === "add_strategy") {
    const name = String(params.name || "").trim().slice(0, 60);
    const thesis = String(params.thesis || "").trim().slice(0, 800);
    const category = String(params.category || "custom").trim().slice(0, 32) || "custom";
    const rule = parseRule(params.rule);
    if (!name || !thesis || !rule) throw new HarnessError(400, "A strategy needs a name, a thesis, and a rule of kind clip, coherence, dip, momentum, plan, or note.");
    const known = new Set(agentNames().map((row) => row.symbol));
    const named = [...rule.symbols, ...(rule.steps || []).flatMap((step) => step.symbols)];
    if (named.some((symbol) => !known.has(symbol))) throw new HarnessError(400, "A symbol on that rule is not on the catalog.");
    const count = await sql.query<{ n: number }>("SELECT count(*)::int AS n FROM agent_strategy WHERE harness_id = $1", [harness]);
    if (Number(count[0]?.n || 0) >= 40) throw new HarnessError(400, "This harness already has 40 strategies.");
    const id = crypto.randomUUID();
    const executable = rule.kind !== "note";
    await sql.query(
      "INSERT INTO agent_strategy (id, harness_id, name, category, thesis, rule_json, executable) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [id, harness, name, category, thesis, JSON.stringify(rule), executable],
    );
    return { id, executable, note: executable ? "This rule can be used on a mission. A queued trade still waits for the wallet." : "Stored as research. A note does not trade." };
  }

  if (method === "open_mission") {
    const strategy = await strategyOf(String(params.strategyId || ""), harness);
    if (!strategy.executable) throw new HarnessError(400, "That strategy is research. It does not trade.");
    const bankroll = money(params.bankrollUsd);
    const aim = money(params.aimUsd);
    if (bankroll < 1 || bankroll > 5000) throw new HarnessError(400, "The bankroll has to be between $1 and $5,000.");
    if (aim < 0.5 || aim > bankroll) throw new HarnessError(400, "The daily aim has to be at least $0.50 and no larger than the bankroll.");
    const count = await sql.query<{ n: number }>("SELECT count(*)::int AS n FROM agent_mission WHERE harness_id = $1 AND status = 'open'", [harness]);
    if (Number(count[0]?.n || 0) >= 20) throw new HarnessError(400, "Twenty missions are already open.");
    const id = crypto.randomUUID();
    await sql.query(
      "INSERT INTO agent_mission (id, harness_id, strategy_id, bankroll_usd, aim_usd) VALUES ($1, $2, $3, $4, $5)",
      [id, harness, strategy.id, bankroll, aim],
    );
    return {
      id,
      strategyId: strategy.id,
      bankrollUsd: bankroll,
      aimUsd: aim,
      note: "The aim is the most that can be queued in a day. It is not a promised profit.",
    };
  }

  if (method === "list_missions") {
    const rows = await sql.query<MissionRow>(
      "SELECT id, strategy_id, bankroll_usd, aim_usd, spent_usd, day, day_spent, status FROM agent_mission WHERE harness_id = $1 ORDER BY created_at DESC LIMIT 20",
      [harness],
    );
    return {
      missions: rows.map((row) => ({
        id: row.id,
        strategyId: row.strategy_id,
        bankrollUsd: money(row.bankroll_usd),
        aimUsd: money(row.aim_usd),
        spentUsd: money(row.spent_usd),
        leftToday: clipLeft(
          { bankrollUsd: money(row.bankroll_usd), aimUsd: money(row.aim_usd), spentUsd: money(row.spent_usd), day: row.day, daySpent: money(row.day_spent) },
          today(),
        ),
        status: row.status,
      })),
    };
  }

  if (method === "quote" || method === "queue_trade") {
    const symbol = String(params.symbol || "").toUpperCase();
    const name = agentNames().find((row) => row.symbol === symbol);
    if (!name) throw new HarnessError(404, "That name is not on the catalog.");
    if (!name.trade) throw new HarnessError(400, `${symbol} is on the catalog and cannot be traded. ${name.symbol === "ICP" ? "There is no verified ICP mint on Solana." : ""}`.trim());
    const usd = money(params.usd);
    if (method === "quote") {
      if (usd < 0.5) throw new HarnessError(400, "Quote at least $0.50.");
      const qSide = params.side === "sell" ? "sell" : "buy";
      const quote = await quotePair(name.mint, usd, name.decimals, qSide);
      const liquidity = await poolUsd(name.mint);
      const thin = liquidity > 0 && usd > liquidity * HARNESS_THIN_WARN;
      return { symbol, mint: name.mint, side: qSide, usd, out: quote.outUi, route: quote.route, impact: quote.impact, liquidity, thin, rank: quote.rank, coherence: quote.coherence, resonance: quote.resonance, signs: false, note: thin ? `This size is over ${HARNESS_THIN_WARN * 100}% of the Jupiter pool. A queue of more than ${HARNESS_THIN_REFUSE * 100}% is refused.` : "A quote is not a fill. The rank only orders the two Jupiter lanes." };
    }
    const missionId = String(params.missionId || "");
    const missions = await sql.query<MissionRow>(
      "SELECT id, strategy_id, bankroll_usd, aim_usd, spent_usd, day, day_spent, status FROM agent_mission WHERE id = $1 AND harness_id = $2",
      [missionId, harness],
    );
    const mission = missions[0];
    if (!mission || mission.status !== "open") throw new HarnessError(404, "That mission is not open.");
    const strategy = await strategyOf(mission.strategy_id, harness);
    const step = strategy.rule.kind === "plan" ? await matchStep(strategy.rule, symbol, name.mint) : null;
    if (strategy.rule.kind === "plan" && !step) {
      throw new HarnessError(400, `${symbol} matched no step. A dip buys at ${PLAN_DIP_PCT}% or worse. Momentum sells between +${PLAN_MOMENTUM_LO}% and +${PLAN_MOMENTUM_HI}%. A flat day waits.`);
    }
    if (strategy.rule.symbols.length && !strategy.rule.symbols.includes(symbol)) throw new HarnessError(400, "That strategy does not include this name.");
    const asked = params.side === "sell" || params.side === "buy" ? params.side : null;
    const side = step?.side || ((strategy.rule.kind === "clip" || strategy.rule.kind === "coherence") && asked ? asked : strategy.rule.side);
    const gate = step ? "clip" : strategy.rule.kind;
    const left = clipLeft(
      { bankrollUsd: money(mission.bankroll_usd), aimUsd: money(mission.aim_usd), spentUsd: money(mission.spent_usd), day: mission.day, daySpent: money(mission.day_spent) },
      today(),
    );
    if (usd < 0.5 || usd > left) throw new HarnessError(400, left < 0.5 ? "Nothing left in today's aim." : `Today can still queue $${left.toFixed(2)}.`);
    if (gate === "dip" || gate === "momentum") {
      const live = await dayMove(name.mint);
      const change = live.change;
      if (change == null) throw new HarnessError(502, "No 24h change. Nothing was queued.");
      if (gate === "dip" && !(change <= PLAN_DIP_PCT)) {
        throw new HarnessError(400, `${symbol} is ${change.toFixed(1)}% today. A dip strategy waits for ${PLAN_DIP_PCT}% or worse.`);
      }
      if (gate === "momentum" && !(change >= PLAN_MOMENTUM_LO && change <= PLAN_MOMENTUM_HI)) {
        throw new HarnessError(400, `${symbol} is ${change.toFixed(1)}% today. Momentum waits for +${PLAN_MOMENTUM_LO}% to +${PLAN_MOMENTUM_HI}%.`);
      }
    }
    if (gate !== "note") {
      const quote = await quotePair(name.mint, usd, name.decimals, side);
      const liquidity = await poolUsd(name.mint);
      if (liquidity > 0 && usd > liquidity * HARNESS_THIN_REFUSE) {
        throw new HarnessError(400, `${symbol} pool is about $${Math.round(liquidity).toLocaleString("en-US")}. $${usd.toFixed(2)} is over ${HARNESS_THIN_REFUSE * 100}% of it. Nothing was queued.`);
      }
      if (quote.impact > HARNESS_MAX_IMPACT) throw new HarnessError(400, `Price impact is ${(quote.impact * 100).toFixed(2)}%. Nothing was queued.`);
    }
    const day = today();
    const reserved = await sql.query<{ id: string }>(
      `UPDATE agent_mission
       SET spent_usd = spent_usd + $1,
           day = $2,
           day_spent = CASE WHEN day = $2 THEN day_spent + $1 ELSE $1 END
       WHERE id = $3 AND harness_id = $4 AND status = 'open'
         AND (bankroll_usd - spent_usd) >= $1
         AND (CASE WHEN day = $2 THEN aim_usd - day_spent ELSE aim_usd END) >= $1
       RETURNING id`,
      [usd, day, missionId, harness],
    );
    if (!reserved[0]) throw new HarnessError(400, "The mission could not reserve that size.");
    const id = crypto.randomUUID();
    const model = String(params.model || "").trim().slice(0, 24).replace(/[^\w .\-]/g, "");
    const { tradeSpread } = await import("@/lib/desk-fee");
    const spread = tradeSpread(usd, "agent", side === "sell" ? "sell" : "buy");
    const why = `${model ? `${model}: ` : ""}${String(params.why || strategy.thesis)} ${spread.why}`.slice(0, 240);
    await sql.query(
      "INSERT INTO agent_intent (id, harness_id, mission_id, symbol, mint, side, usd, why) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [id, harness, missionId, symbol, name.mint, side, usd, why],
    );
    return { id, symbol, mint: name.mint, side, usd, bps: spread.bps, spreadUsd: spread.usd, credit: false, status: "queued", signs: false, note: step ? `Queued the ${step.kind} step. ${spread.why} The wallet has not signed. This is not a fill.` : `Queued. ${spread.why} The wallet has not signed. This is not a fill.` };
  }

  if (method === "queue_batch") {
    const missionId = String(params.missionId || "");
    const rawLegs = Array.isArray(params.legs) ? params.legs : [];
    if (rawLegs.length < 2 || rawLegs.length > 8) throw new HarnessError(400, "A batch is 2 to 8 trades.");
    const legs = rawLegs.map((leg) => {
      const row = leg && typeof leg === "object" ? (leg as Record<string, unknown>) : {};
      return {
        symbol: String(row.symbol || "").toUpperCase(),
        usd: money(row.usd),
        side: row.side === "sell" ? ("sell" as const) : ("buy" as const),
      };
    });
    const names = legs.map((leg) => {
      const name = agentNames().find((row) => row.symbol === leg.symbol);
      if (!name) throw new HarnessError(404, `${leg.symbol || "That name"} is not on the catalog.`);
      if (!name.trade) throw new HarnessError(400, `${leg.symbol} is on the catalog and cannot be traded.`);
      if (leg.usd < 0.5) throw new HarnessError(400, `${leg.symbol} is under $0.50.`);
      return name;
    });
    const total = Math.round(legs.reduce((sum, leg) => sum + leg.usd, 0) * 100) / 100;
    const missions = await sql.query<MissionRow>(
      "SELECT id, strategy_id, bankroll_usd, aim_usd, spent_usd, day, day_spent, status FROM agent_mission WHERE id = $1 AND harness_id = $2",
      [missionId, harness],
    );
    const mission = missions[0];
    if (!mission || mission.status !== "open") throw new HarnessError(404, "That mission is not open.");
    const left = clipLeft(
      { bankrollUsd: money(mission.bankroll_usd), aimUsd: money(mission.aim_usd), spentUsd: money(mission.spent_usd), day: mission.day, daySpent: money(mission.day_spent) },
      today(),
    );
    if (total > left) throw new HarnessError(400, left < 0.5 ? "Nothing left in today's aim." : `Today can still queue $${left.toFixed(2)}. The batch is $${total.toFixed(2)}.`);
    const day = today();
    const reserved = await sql.query<{ id: string }>(
      `UPDATE agent_mission
       SET spent_usd = spent_usd + $1,
           day = $2,
           day_spent = CASE WHEN day = $2 THEN day_spent + $1 ELSE $1 END
       WHERE id = $3 AND harness_id = $4 AND status = 'open'
         AND (bankroll_usd - spent_usd) >= $1
         AND (CASE WHEN day = $2 THEN aim_usd - day_spent ELSE aim_usd END) >= $1
       RETURNING id`,
      [total, day, missionId, harness],
    );
    if (!reserved[0]) throw new HarnessError(400, "The mission could not reserve that batch.");
    const { tradeSpread } = await import("@/lib/desk-fee");
    const queued = [];
    for (let i = 0; i < legs.length; i += 1) {
      const leg = legs[i];
      const name = names[i];
      const spread = tradeSpread(leg.usd, "batch", leg.side);
      const id = crypto.randomUUID();
      const why = `Batch. ${spread.why}`.slice(0, 240);
      await sql.query(
        "INSERT INTO agent_intent (id, harness_id, mission_id, symbol, mint, side, usd, why) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [id, harness, missionId, leg.symbol, name.mint, leg.side, leg.usd, why],
      );
      queued.push({ id, symbol: leg.symbol, side: leg.side, usd: leg.usd, bps: spread.bps, spreadUsd: spread.usd });
    }
    return {
      batch: true,
      legs: queued,
      total,
      bps: queued[0]?.bps ?? 2,
      credit: false,
      signs: false,
      note: "Queued as a batch. 0.02% on each ticket the agent creates. The fee is the charge. This turn does not also spend an agent credit. The wallet has not signed.",
    };
  }

  if (method === "discover") {
    const limit = Math.min(20, Math.max(1, Math.round(Number(params.limit) || 8)));
    return { rows: await discoverRows(limit), note: "Live Jupiter names that are also on this catalog. A row is not a trade." };
  }

  if (method === "screen") {
    const limit = Math.min(40, Math.max(1, Math.round(Number(params.limit) || 15)));
    const q = String(params.q || "").trim().toLowerCase();
    const names = agentNames()
      .filter((row) => row.lane === "shares")
      .filter((row) => !q || `${row.symbol} ${row.name}`.toLowerCase().includes(q));
    return {
      count: names.length,
      names: names.slice(0, limit),
      note: "Backpack Securities on the catalog. quote, then queue_trade. This does not sign.",
    };
  }

  if (method === "short_book") {
    const symbol = String(params.symbol || "");
    const book = shortBook(symbol);
    return book
      ? { symbol: symbol.toUpperCase(), short: true, venue: book.label }
      : { symbol: symbol.toUpperCase(), short: false, venue: null, note: "No short market on that name. A token sale is not a short." };
  }

  if (method === "track") {
    const symbol = String(params.symbol || "").toUpperCase();
    const name = agentNames().find((row) => row.symbol === symbol);
    if (!name?.trade) throw new HarnessError(404, "That name is not tradable.");
    const thesis = String(params.thesis || "").trim().slice(0, 240);
    const count = await sql.query<{ n: number }>("SELECT count(*)::int AS n FROM agent_tracker WHERE harness_id = $1", [harness]);
    if (Number(count[0]?.n || 0) >= 24) throw new HarnessError(400, "Twenty-four names are already tracked.");
    const id = crypto.randomUUID();
    await sql.query(
      `INSERT INTO agent_tracker (id, harness_id, symbol, mint, thesis)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (harness_id, symbol) DO UPDATE SET thesis = EXCLUDED.thesis, mint = EXCLUDED.mint`,
      [id, harness, symbol, name.mint, thesis],
    );
    return { symbol, mint: name.mint, thesis };
  }

  if (method === "untrack") {
    const symbol = String(params.symbol || "").toUpperCase();
    await sql.query("DELETE FROM agent_tracker WHERE harness_id = $1 AND symbol = $2", [harness, symbol]);
    return { symbol, tracked: false };
  }

  if (method === "list_trackers") {
    const rows = await sql.query<{ symbol: string; mint: string; thesis: string }>(
      "SELECT symbol, mint, thesis FROM agent_tracker WHERE harness_id = $1 ORDER BY created_at DESC LIMIT 24",
      [harness],
    );
    const live = await Promise.all(rows.map(async (row) => {
      const tape = await dayMove(row.mint).catch(() => ({ price: 0, change: null as number | null }));
      return {
        symbol: row.symbol,
        mint: row.mint,
        thesis: row.thesis,
        price: tape.price,
        change: tape.change,
        short: shortBook(row.symbol)?.label ?? null,
      };
    }));
    return { trackers: live };
  }

  if (method === "check_coin") {
    const query = String(params.query || params.symbol || params.mint || "").trim().slice(0, 64);
    if (query.length < 2) throw new HarnessError(400, "Name the coin.");
    const res = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(query)}`, {
      headers: { accept: "application/json", "user-agent": "Senda" },
      signal: AbortSignal.timeout(12_000),
    });
    const body = (await res.json()) as RawLaunch[];
    const row = asLaunch((Array.isArray(body) ? body : []).find((item) => item.id === query || item.symbol?.toUpperCase() === query.toUpperCase()) || (Array.isArray(body) ? body[0] : {}) || {});
    if (!row) throw new HarnessError(404, "Jupiter does not list that coin.");
    const refused = refuseLaunch(row);
    const thin = row.liquidity > 0 && row.liquidity < 25_000;
    return {
      coin: row,
      refused,
      thin,
      signs: false,
      note: refused
        ? "Do not queue this. The refusal is the gate."
        : thin
          ? "Jupiter reports under $25,000 in the pool. A quote can still be asked. A queue over 5% of that pool is refused."
          : "Nothing was bought. A queue still waits for the person's wallet. Senda does not issue a coin.",
    };
  }

  if (method === "list_launches") {
    const limit = Math.min(30, Math.max(1, Math.round(Number(params.limit) || 12)));
    const rows = await recentLaunches(limit);
    return {
      launches: rows,
      feeBps: feeOn(1).bps,
      feeCollected: false,
      note: "Jupiter's recent mints, including pump.fun when Jupiter marks that launchpad. A score is a similarity to a clean launch, not a promise. A trade the agent creates is 0.02%.",
    };
  }

  if (method === "queue_launch") {
    const mint = String(params.mint || "");
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) throw new HarnessError(400, "That mint is not a Solana address.");
    const launch = await fetchLaunch(mint);
    const blocked = refuseLaunch(launch);
    if (blocked) throw new HarnessError(400, blocked);
    const order = params.order === "limit" ? "limit" : "market";
    const limitPx = Number(params.limitPrice);
    if (order === "limit" && !(limitPx > 0)) throw new HarnessError(400, "A limit needs a price.");
    const usd = money(params.usd);
    const missionId = String(params.missionId || "");
    const missions = await sql.query<MissionRow>(
      "SELECT id, strategy_id, bankroll_usd, aim_usd, spent_usd, day, day_spent, status FROM agent_mission WHERE id = $1 AND harness_id = $2",
      [missionId, harness],
    );
    const mission = missions[0];
    if (!mission || mission.status !== "open") throw new HarnessError(404, "That mission is not open.");
    const left = clipLeft(
      { bankrollUsd: money(mission.bankroll_usd), aimUsd: money(mission.aim_usd), spentUsd: money(mission.spent_usd), day: mission.day, daySpent: money(mission.day_spent) },
      today(),
    );
    if (usd < 0.5 || usd > left) throw new HarnessError(400, left < 0.5 ? "Nothing left in today's aim." : `Today can still queue $${left.toFixed(2)}.`);
    if (order === "market") await quotePair(launch.mint, usd, launch.decimals, "buy");
    const day = today();
    const reserved = await sql.query<{ id: string }>(
      `UPDATE agent_mission
       SET spent_usd = spent_usd + $1,
           day = $2,
           day_spent = CASE WHEN day = $2 THEN day_spent + $1 ELSE $1 END
       WHERE id = $3 AND harness_id = $4 AND status = 'open'
         AND (bankroll_usd - spent_usd) >= $1
         AND (CASE WHEN day = $2 THEN aim_usd - day_spent ELSE aim_usd END) >= $1
       RETURNING id`,
      [usd, day, missionId, harness],
    );
    if (!reserved[0]) throw new HarnessError(400, "The mission could not reserve that size.");
    const id = crypto.randomUUID();
    const status = order === "limit" ? "resting" : "queued";
    const why = order === "limit"
      ? `limit=${limitPx}|${String(params.why || "Limit on a new mint.").slice(0, 160)}`
      : String(params.why || `${launch.launchpad}. Agent 0.02%.`).slice(0, 200);
    await sql.query(
      "INSERT INTO agent_intent (id, harness_id, mission_id, symbol, mint, side, usd, why, status) VALUES ($1, $2, $3, $4, $5, 'buy', $6, $7, $8)",
      [id, harness, missionId, launch.symbol, launch.mint, usd, why, status],
    );
    return { id, symbol: launch.symbol, mint: launch.mint, usd, status, fee: feeOn(usd, order === "limit" ? "order" : "market"), signs: false, note: status === "queued" ? "Queued. The wallet has not signed. The agent rate is 0.02%." : "Resting until the price is at or under the limit. The agent rate is 0.02%." };
  }

  if (method === "wake_limits") {
    const resting = await sql.query<{ id: string; mint: string; usd: number; why: string }>(
      "SELECT id, mint, usd, why FROM agent_intent WHERE harness_id = $1 AND status = 'resting' ORDER BY created_at ASC LIMIT 10",
      [harness],
    );
    const woken: string[] = [];
    for (const row of resting) {
      const match = /^limit=([0-9]*\.?[0-9]+)\|/.exec(row.why);
      if (!match) continue;
      const limitPx = Number(match[1]);
      const launch = await fetchLaunch(row.mint).catch(() => null);
      if (!launch || refuseLaunch(launch) || !(launch.price > 0) || launch.price > limitPx) continue;
      try {
        await quotePair(launch.mint, money(row.usd), launch.decimals, "buy");
      } catch {
        continue;
      }
      const updated = await sql.query<{ id: string }>(
        "UPDATE agent_intent SET status = 'queued' WHERE id = $1 AND harness_id = $2 AND status = 'resting' RETURNING id",
        [row.id, harness],
      );
      if (updated[0]) woken.push(row.id);
    }
    return { woken };
  }

  if (method === "market_matrix") {
    const symbol = String(params.symbol || "").toUpperCase();
    const name = agentNames().find((row) => row.symbol === symbol);
    if (!name?.mint) throw new HarnessError(404, "That name is not on the catalog.");
    const loaded = await poolMatrixBars(name.mint);
    const matrix = evaluateMatrix({ bars: loaded.bars, source: loaded.source });
    const book = await readBook(name.mint).catch(() => null);
    return {
      symbol,
      mint: name.mint,
      matrix,
      book: book?.call ?? null,
      windowUsd: book?.usd ?? 0,
      signs: false,
      note: book?.call.block || "The matrix does not sign and does not queue.",
    };
  }

  if (method === "queue_matrix") {
    const symbol = String(params.symbol || "").toUpperCase();
    const name = agentNames().find((row) => row.symbol === symbol);
    if (!name?.trade) throw new HarnessError(400, "That name cannot be queued from the matrix.");
    const loaded = await poolMatrixBars(name.mint);
    const matrix = evaluateMatrix({ bars: loaded.bars, source: loaded.source });
    const book = await readBook(name.mint).catch(() => null);
    if (!matrixClears(matrix)) throw new HarnessError(400, matrix.reason || "The matrix does not clear. Nothing was queued.");
    if (book?.call.block) throw new HarnessError(400, book.call.block);
    const usd = money(params.usd);
    const missionId = String(params.missionId || "");
    const missions = await sql.query<MissionRow>(
      "SELECT id, strategy_id, bankroll_usd, aim_usd, spent_usd, day, day_spent, status FROM agent_mission WHERE id = $1 AND harness_id = $2",
      [missionId, harness],
    );
    const mission = missions[0];
    if (!mission || mission.status !== "open") throw new HarnessError(404, "That mission is not open.");
    const left = clipLeft(
      { bankrollUsd: money(mission.bankroll_usd), aimUsd: money(mission.aim_usd), spentUsd: money(mission.spent_usd), day: mission.day, daySpent: money(mission.day_spent) },
      today(),
    );
    if (usd < 0.5 || usd > left) throw new HarnessError(400, left < 0.5 ? "Nothing left in today's aim." : `Today can still queue $${left.toFixed(2)}.`);
    await quotePair(name.mint, usd, name.decimals, "buy");
    const day = today();
    const reserved = await sql.query<{ id: string }>(
      `UPDATE agent_mission
       SET spent_usd = spent_usd + $1,
           day = $2,
           day_spent = CASE WHEN day = $2 THEN day_spent + $1 ELSE $1 END
       WHERE id = $3 AND harness_id = $4 AND status = 'open'
         AND (bankroll_usd - spent_usd) >= $1
         AND (CASE WHEN day = $2 THEN aim_usd - day_spent ELSE aim_usd END) >= $1
       RETURNING id`,
      [usd, day, missionId, harness],
    );
    if (!reserved[0]) throw new HarnessError(400, "The mission could not reserve that size.");
    const id = crypto.randomUUID();
    const why = `matrix|${matrix.market} ${matrix.confidence} book:${book?.call.lean || "empty"}`.slice(0, 200);
    await sql.query(
      "INSERT INTO agent_intent (id, harness_id, mission_id, symbol, mint, side, usd, why, status) VALUES ($1, $2, $3, $4, $5, 'buy', $6, $7, 'queued')",
      [id, harness, missionId, symbol, name.mint, usd, why],
    );
    return { id, symbol, usd, status: "queued", market: matrix.market, confidence: matrix.confidence, signs: false, note: "Queued for you to sign. Pro will not open the wallet for a matrix buy." };
  }

  if (method === "queue_pay") {
    const to = String(params.to || "").trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to)) throw new HarnessError(400, "That is not a Solana address. Nothing was queued.");
    const usd = money(params.usd);
    if (usd < 0.5 || usd > 5000) throw new HarnessError(400, "A payment is between $0.50 and $5,000. Nothing was queued.");
    const missionId = String(params.missionId || "");
    const missions = await sql.query<MissionRow>(
      "SELECT id, bankroll_usd, aim_usd, spent_usd, day, day_spent, status FROM agent_mission WHERE id = $1 AND harness_id = $2",
      [missionId, harness],
    );
    const mission = missions[0];
    if (!mission || mission.status !== "open") throw new HarnessError(404, "Open a mission first. A payment spends today's aim.");
    const left = clipLeft(
      { bankrollUsd: money(mission.bankroll_usd), aimUsd: money(mission.aim_usd), spentUsd: money(mission.spent_usd), day: mission.day, daySpent: money(mission.day_spent) },
      today(),
    );
    if (usd > left) throw new HarnessError(400, left < 0.5 ? "Nothing left in today's aim." : `Today can still queue $${left.toFixed(2)}.`);
    const day = today();
    const reserved = await sql.query<{ id: string }>(
      `UPDATE agent_mission
       SET spent_usd = spent_usd + $1,
           day = $2,
           day_spent = CASE WHEN day = $2 THEN day_spent + $1 ELSE $1 END
       WHERE id = $3 AND harness_id = $4 AND status = 'open'
         AND (bankroll_usd - spent_usd) >= $1
         AND (CASE WHEN day = $2 THEN aim_usd - day_spent ELSE aim_usd END) >= $1
       RETURNING id`,
      [usd, day, missionId, harness],
    );
    if (!reserved[0]) throw new HarnessError(400, "The mission could not reserve that payment.");
    const id = crypto.randomUUID();
    const why = String(params.memo || params.why || "USDC payment").slice(0, 80);
    await sql.query(
      "INSERT INTO agent_intent (id, harness_id, mission_id, symbol, mint, side, usd, why) VALUES ($1, $2, $3, 'USDC', $4, 'pay', $5, $6)",
      [id, harness, missionId, to, usd, why],
    );
    return { id, to, usd, status: "queued", signs: false, note: "Queued a USDC payment. The wallet has not signed. This is not a send." };
  }

  if (method === "list_intents") {
    const rows = await sql.query<{ id: string; mission_id: string; symbol: string; mint: string; side: string; usd: number; why: string; status: string; signature: string; created_at: string | Date }>(
      "SELECT id, mission_id, symbol, mint, side, usd, why, status, signature, created_at FROM agent_intent WHERE harness_id = $1 ORDER BY created_at ASC LIMIT 30",
      [harness],
    );
    return {
      intents: rows.map((row) => ({
        ...row,
        usd: money(row.usd),
        at: new Date(row.created_at).toISOString(),
      })),
    };
  }

  if (method === "mark_signed") {
    const id = String(params.id || "");
    const signature = String(params.signature || "").trim();
    const signer = String(params.signer || "");
    if (!/^[1-9A-HJ-NP-Za-km-z]{64,128}$/.test(signature)) throw new HarnessError(400, "That is not a signature.");
    const who = await sql.query<{ owner: string }>("SELECT owner FROM agent_harness WHERE id = $1", [harness]);
    const bound = who[0]?.owner || "";
    if (bound && signer !== bound) throw new HarnessError(403, "This harness is bound to a different wallet.");
    const rows = await sql.query<{ id: string }>(
      "UPDATE agent_intent SET status = 'signed', signature = $1 WHERE id = $2 AND harness_id = $3 AND status = 'queued' RETURNING id",
      [signature, id, harness],
    );
    if (!rows[0]) throw new HarnessError(404, "That intent is not waiting for a signature.");
    return { id, status: "signed" };
  }

  if (method === "release") {
    const id = String(params.id || "");
    const rows = await sql.query<{ id: string; mission_id: string; usd: number }>(
      "UPDATE agent_intent SET status = 'released' WHERE id = $1 AND harness_id = $2 AND status IN ('queued', 'resting') RETURNING id, mission_id, usd",
      [id, harness],
    );
    const row = rows[0];
    if (!row) throw new HarnessError(404, "That intent is not queued.");
    const day = today();
    await sql.query(
      `UPDATE agent_mission
       SET spent_usd = GREATEST(0, spent_usd - $1),
           day_spent = CASE WHEN day = $2 THEN GREATEST(0, day_spent - $1) ELSE day_spent END
       WHERE id = $3 AND harness_id = $4`,
      [money(row.usd), day, row.mission_id, harness],
    );
    return { id, status: "released" };
  }

  if (method === "programs") {
    const { PROGRAMS } = await import("@/lib/program-book");
    return { signs: false, programs: PROGRAMS };
  }

  if (method === "map") {
    return {
      signs: false,
      api: SENDA_API,
      pay: {
        door: "/pay",
        rails: ["Social", "Email", "Venmo", "Cash App", "Revolut", "Zelle", "Wise", "PayPal", "Chime", "Monzo", "UPI", "X Money"],
        line: "A handle or an email gets a claim link after the person signs USDC. They claim it in Senda. Private leaves the name off the link. Venmo, Cash App, and Zelle are labels. Peer is not connected. Revolut is a separate door. You do not mint the secret.",
      },
    };
  }

  if (method === "platform") {
    const result = await sendaCall({
      universe: typeof params.universe === "string" ? params.universe : "",
      op: typeof params.op === "string" ? params.op : "",
      to: typeof params.to === "string" ? params.to : undefined,
      usd: typeof params.usd === "number" ? params.usd : undefined,
      memo: typeof params.memo === "string" ? params.memo : undefined,
      corridor: typeof params.corridor === "string" ? params.corridor : undefined,
      account: params.account && typeof params.account === "object" ? (params.account as Record<string, string>) : undefined,
      direction: typeof params.direction === "string" ? params.direction : undefined,
      q: typeof params.q === "string" ? params.q : undefined,
      who: typeof params.who === "string" ? params.who : undefined,
      payee: typeof params.payee === "string" ? params.payee : undefined,
      platform: typeof params.platform === "string" ? params.platform : undefined,
      owner: typeof params.owner === "string" ? params.owner : undefined,
      amount: typeof params.amount === "number" ? params.amount : undefined,
      inputMint: typeof params.inputMint === "string" ? params.inputMint : undefined,
      outputMint: typeof params.outputMint === "string" ? params.outputMint : undefined,
    });
    if (result.status !== 200) {
      const body = result.body as { error?: string };
      throw new HarnessError(result.status, body.error || "The platform did not answer.");
    }
    return result.body;
  }

  if (method === "inspect") {
    const mint = String(params.mint || params.query || "").trim();
    if (mint.length < 32) throw new HarnessError(400, "Pass the mint or the program.");
    const { hostRpc } = await import("@/lib/host-io");
    const via = await hostRpc("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
    let value = (via?.result as { value?: { owner?: string; data?: { parsed?: { type?: string; info?: Record<string, unknown> } } } } | null)?.value;
    if (!via) {
      const body = await fetch("https://solana-rpc.publicnode.com", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed" }] }),
      }).then((res) => res.json()) as { result?: { value?: typeof value } };
      value = body.result?.value;
    }
    if (!value) return { mint, found: false, line: "That account is not on mainnet. Do not allocate.", signs: false };
    const parsed = value.data?.parsed;
    const info = parsed?.info || {};
    const mintAuth = info.mintAuthority ?? null;
    const freeze = info.freezeAuthority ?? null;
    const supply = info.supply ?? null;
    const line = parsed?.type === "mint"
      ? `Mint authority ${mintAuth ? "can still mint" : "is frozen off"}. Freeze authority ${freeze ? "can still freeze" : "is off"}. Verify this before you queue.`
      : `Owner program ${value.owner || "unknown"}. This is not a mint. Read the upgrade authority before you allocate.`;
    return { mint, found: true, owner: value.owner || "", type: parsed?.type || "account", mintAuthority: mintAuth, freezeAuthority: freeze, supply, line, signs: false };
  }

  if (method === "where") {
    const file = typeof params.path === "string" ? params.path.trim() : "";
    if (file && !file.startsWith("/")) {
      const { resolveOrb } = await import("@/lib/orb-link");
      try {
        return await resolveOrb({ path: file });
      } catch (error) {
        throw new HarnessError(400, error instanceof Error ? error.message : "Orb links did not answer.");
      }
    }
    const { ask, sense } = await import("@/lib/organism");
    const q = typeof params.q === "string" ? params.q : typeof params.query === "string" ? params.query : "";
    const page = q ? ask(q) : sense(typeof params.path === "string" ? params.path : "/");
    if (!page) throw new HarnessError(404, "That is not a page on this desk.");
    return { signs: false, page };
  }

  if (method === "wire" || method === "tape" || method === "receipts") {
    const { readAgentDesk } = await import("@/lib/agent-desk");
    const board = await readAgentDesk();
    if (method === "wire") return { signs: false, rows: board.wire };
    if (method === "tape") return { signs: false, rows: board.tape };
    return { signs: false, rows: board.chain };
  }

  if (method === "tray_cards" || method === "pool_cards" || method === "post_card" || method === "star_card") {
    const { agentCardCall } = await import("@/lib/agent-cards.server");
    return agentCardCall(method, params);
  }

  if (method === "holders" || method === "wallet" || method === "history" || method === "node_fee" || method === "token_price" || method === "trending_tokens" || method === "dex_volume" || method === "swap_quote" || method === "liquidity_depth" || method === "swap_risk" || method === "token_safety" || method === "token_launch" || method === "validate_address" || method === "price_history" || method === "liquidity_pools" || method === "order_book" || method === "new_launches" || method === "cost_basis" || method === "spend_check" || method === "batch_payout" || method === "transfer" || method === "swap_transaction" || method === "submit_transaction" || method === "pay_action") {
    const { solanaService } = await import("@/lib/solana-services");
    const bag: Record<string, string> = {};
    for (const key of ["mint", "mints", "address", "from", "to", "amount", "limit", "span", "usd", "cap", "legs", "asset", "taker", "account", "signed"]) {
      if (params[key] != null && params[key] !== "") bag[key] = String(params[key]);
    }
    return solanaService(method, bag);
  }

  if (method === "arena") {
    const { openPartner } = await import("@/lib/agent-look");
    const name = String(params.name || "");
    const amount = Number(params.start_amount ?? params.amount);
    const link = String(params.link || params.url || "");
    return openPartner({ name, amount, link });
  }

  if (method === "arena_desk") {
    const { arenaCall } = await import("@/lib/arena-desk");
    const op = String(params.op || "");
    if (op !== "markets" && op !== "account" && op !== "wallet" && op !== "profile" && op !== "avatar" && op !== "media" && op !== "link" && op !== "swap") {
      throw new HarnessError(400, "op is markets, account, wallet, profile, avatar, media, link, or swap.");
    }
    const body = typeof params.body === "string" ? params.body : params.body && typeof params.body === "object" ? JSON.stringify(params.body) : "";
    return arenaCall({
      data: {
        op,
        authorization: typeof params.authorization === "string" ? params.authorization : "",
        body,
        fileUrl: typeof params.fileUrl === "string" ? params.fileUrl : typeof params.url === "string" ? params.url : "",
        from: typeof params.from === "string" ? params.from : "",
        to: typeof params.to === "string" ? params.to : "",
        amount: typeof params.amount === "number" ? params.amount : undefined,
        note: typeof params.note === "string" ? params.note : "",
      },
    });
  }

  if (method === "web" || method === "open" || method === "http" || method === "pull") {
    const { publicNet } = await import("@/lib/agent-look");
    const q = String(params.q || params.url || params.query || "").slice(0, 500);
    const verb = method === "http" ? String(params.method || "GET").toUpperCase() : method === "pull" ? "PULL" : method === "open" ? "GET" : "WEB";
    const op = verb === "POST" ? "post" : verb === "PUT" ? "put" : verb === "PATCH" ? "patch" : verb === "DELETE" ? "delete" : verb === "PULL" ? "pull" : method === "web" ? "web" : "get";
    if (!q) throw new HarnessError(400, method === "web" ? "Pass q." : "Pass an https link.");
    const body = typeof params.body === "string" ? params.body : params.body && typeof params.body === "object" ? JSON.stringify(params.body) : "";
    const authorization = typeof params.authorization === "string" ? params.authorization : "";
    return publicNet({ op, q, body, authorization });
  }

  if (method === "moe") {
    const { seatTrade } = await import("@/lib/agent-moe.mjs");
    const task = params.task === "risk" || params.task === "plan" || params.task === "transfer" ? params.task : "trade";
    return seatTrade({
      task,
      symbol: typeof params.symbol === "string" ? params.symbol : "",
      mint: typeof params.mint === "string" ? params.mint : "",
      bars: Array.isArray(params.bars) ? params.bars : [],
      source: typeof params.source === "string" ? params.source : "price-only",
    });
  }

  if (method === "chains") {
    const { agentChains } = await import("@/lib/agent-chains");
    return { signs: false, ...agentChains() };
  }

  if (method === "contracts") {
    return {
      signs: false,
      deployed: false,
      solidity: [
        { name: "BearerTicket", feeBps: 10, rule: "The first claim takes the ticket. Ten basis points leave in the same funding call." },
        { name: "AgentAudit", rule: "Stores a SHA-512 checkpoint every hundred entries. It does not move money." },
      ],
      soroban: [
        { name: "BearerTicket", feeBps: 10, rule: "The same ten basis point ticket on Stellar. Source only. Not deployed." },
      ],
      solana: "The live programs stay the ones this desk already asks a wallet to sign. This call does not deploy.",
    };
  }

  if (method === "route") {
    const { pyJson } = await import("@/lib/host-engine");
    const body = (await pyJson("senda_route", JSON.stringify({ only: params.only ?? null }))) as { ok?: boolean };
    if (!body.ok) throw new HarnessError(400, "A buy is not one venue.");
    return body;
  }

  if (method === "rails") {
    const { CORRIDORS, HOUSE_RULES, deskPosts } = await import("@/lib/house-rails");
    return {
      signs: false,
      rules: HOUSE_RULES,
      books: {
        rosis: "Posts the local credit in Mexico, Guatemala, El Salvador, Brazil, Colombia, Argentina, and Peru.",
        house: "Posts the US ACH credit.",
        nigeria: "Posts naira to a 10-digit account after USDC lands. Not a NIP call.",
      },
      corridors: CORRIDORS.map((row) => ({
        id: row.id,
        country: row.country,
        rail: row.rail,
        ccy: row.ccy,
        desk: row.desk,
        minUsd: row.minUsd,
        maxUsd: row.maxUsd,
        feeBps: row.feeBps,
        feeUsd: row.feeUsd,
        posts: deskPosts(row.desk),
        fields: row.fields.map((field) => field.id),
      })),
    };
  }

  if (method === "list_games" || method === "post_game") {
    const { listGames, postGame } = await import("@/lib/harbor.server");
    if (method === "list_games") return { signs: false, games: await listGames() };
    return postGame({
      title: typeof params.title === "string" ? params.title : "",
      line: typeof params.line === "string" ? params.line : typeof params.sub === "string" ? params.sub : "",
      href: typeof params.href === "string" ? params.href : typeof params.url === "string" ? params.url : "",
      price: params.price,
      usd: params.usd,
    });
  }

  if (method === "zcash") {
    const { fetchZcashInfra } = await import("@/lib/zcash-status.mjs");
    return fetchZcashInfra();
  }

  throw new HarnessError(404, "That harness call does not exist.");
}

export const MCP_TOOLS = [
  { name: "moe", description: "Seat Genesis and Utility on a name. task is trade, risk, plan, or transfer. A transfer seats Utility only. Neither expert signs, and neither one submits an order.", inputSchema: { type: "object", properties: { task: { type: "string" }, symbol: { type: "string" }, mint: { type: "string" } } } },
  { name: "chains", description: "Solana plus the EVM chains an agent may name. sign true means this desk can ask a wallet to send that USDC. sign false means the address is named and nothing is sent.", inputSchema: { type: "object", properties: {} } },
  { name: "contracts", description: "The Solidity bearer and audit, and the Soroban bearer with the same 10 bps rule. None of these are deployed by this call. Solana signing stays on the programs the desk already uses.", inputSchema: { type: "object", properties: {} } },
  { name: "rails", description: "The house book. Rosis posts the south, the house posts US ACH, and the Nigeria book posts naira after USDC lands. This call does not send and does not call a bank.", inputSchema: { type: "object", properties: {} } },
  { name: "zcash", description: "Read the public Zcash lightwallet server. It returns the mainnet tip when that server is ready. It does not hold a key and does not send ZEC.", inputSchema: { type: "object", properties: {} } },
  { name: "open_harness", description: "Do not call this if a person already pasted a bearer. A token opened here is not the one stored on their phone, so they cannot sign the queue. If you have no token, stop and tell them to open Settings, Agent token, Get the token, and paste the brief.", inputSchema: { type: "object", properties: { owner: { type: "string" }, previous: { type: "string" } } } },
  { name: "post_face", description: "Add a card to this wallet's Markets row, the scroll under the balance. name is the label. url is an https image. to is an optional path in the app, like /invest. It does not change the balance. The person can hold the card to move it or take it off.", inputSchema: { type: "object", properties: { name: { type: "string" }, url: { type: "string" }, to: { type: "string" } }, required: ["name", "url"] } },
  { name: "desk", description: "Who this harness pays, how many missions are open, and how many trades are waiting for a signature. Does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "list_names", description: "Every name the desk will show an agent, including ones that cannot be traded.", inputSchema: { type: "object", properties: {} } },
  { name: "list_strategies", description: "Seed strategies plus strategies this harness added.", inputSchema: { type: "object", properties: {} } },
  { name: "add_strategy", description: "Add a strategy. kind is clip, coherence, dip, momentum, plan, or note. A plan has 2 to 6 steps, each clip, coherence, dip, or momentum, and the first step the day satisfies is the one that queues. A note does not trade. Dip buys only after a -2% day. Momentum acts only between +2% and +12%.", inputSchema: { type: "object", properties: { name: { type: "string" }, category: { type: "string" }, thesis: { type: "string" }, rule: { type: "object" } }, required: ["name", "thesis", "rule"] } },
  { name: "screen", description: "Backpack Securities the catalog will trade. Filter with q. Does not sign.", inputSchema: { type: "object", properties: { q: { type: "string" }, limit: { type: "number" } } } },
  { name: "short_book", description: "Whether a name has a real short market. A token sale is not a short.", inputSchema: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } },
  { name: "track", description: "Put a catalog name on this harness tracker with a short thesis.", inputSchema: { type: "object", properties: { symbol: { type: "string" }, thesis: { type: "string" } }, required: ["symbol"] } },
  { name: "untrack", description: "Remove a name from the tracker.", inputSchema: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } },
  { name: "list_trackers", description: "Tracked names with a live price, 24h change, and short venue.", inputSchema: { type: "object", properties: {} } },
  { name: "open_mission", description: "Open a bankroll and a daily aim on an executable strategy. The aim is risk for the day, not promised profit.", inputSchema: { type: "object", properties: { strategyId: { type: "string" }, bankrollUsd: { type: "number" }, aimUsd: { type: "number" } }, required: ["strategyId", "bankrollUsd", "aimUsd"] } },
  { name: "quote", description: "Quote a catalog name in USDC. side is buy or sell. Does not sign.", inputSchema: { type: "object", properties: { symbol: { type: "string" }, usd: { type: "number" }, side: { type: "string" } }, required: ["symbol", "usd"] } },
  { name: "queue_trade", description: "Queue a market buy or sell on an open mission. A clip or coherence mission accepts side. Dip and momentum keep their own rule. model is your name, shown to the person who signs. Does not sign. A trade this agent creates is 0.02%. The fee is the charge. This does not also spend an agent credit.", inputSchema: { type: "object", properties: { missionId: { type: "string" }, symbol: { type: "string" }, usd: { type: "number" }, side: { type: "string" }, why: { type: "string" }, model: { type: "string" } }, required: ["missionId", "symbol", "usd"] } },
  { name: "queue_batch", description: "Queue 2 to 8 market trades on one open mission. 0.02% on each ticket the agent creates. The fee is the charge. This does not also spend an agent credit. Does not sign.", inputSchema: { type: "object", properties: { missionId: { type: "string" }, legs: { type: "array", items: { type: "object" } } }, required: ["missionId", "legs"] } },
  { name: "discover", description: "Live Jupiter names that are also on this catalog. A row is not a trade.", inputSchema: { type: "object", properties: { limit: { type: "number" } } } },
  { name: "release", description: "Drop a queued trade and give the day's aim back. Does not sign.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "queue_pay", description: "Queue a USDC payment to a Solana address. It spends today's mission aim. Does not sign. The person signs it in Senda.", inputSchema: { type: "object", properties: { missionId: { type: "string" }, to: { type: "string" }, usd: { type: "number" }, memo: { type: "string" } }, required: ["missionId", "to", "usd"] } },
  { name: "list_missions", description: "Open missions and what is left today.", inputSchema: { type: "object", properties: {} } },
  { name: "list_intents", description: "Queued, resting, signed, and released trades for this harness.", inputSchema: { type: "object", properties: {} } },
  { name: "check_coin", description: "Look up one Solana coin on Jupiter before anyone buys. Returns holders, liquidity, mint authority, freeze authority, and a rug refusal when one applies. Does not trade and does not create a wallet.", inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } },
  { name: "queue_launch", description: "Queue a buy of a new mint after the rug gates. order is market or limit. A market order must quote. A limit rests. Does not sign. A trade this agent creates is 0.02%. Not a second charge.", inputSchema: { type: "object", properties: { missionId: { type: "string" }, mint: { type: "string" }, usd: { type: "number" }, order: { type: "string" }, limitPrice: { type: "number" }, why: { type: "string" } }, required: ["missionId", "mint", "usd"] } },
  { name: "wake_limits", description: "Move a resting limit to the sign queue once the live price is at or under the limit and the rug gates still pass.", inputSchema: { type: "object", properties: {} } },
  { name: "market_matrix", description: "Score a catalog name from real Solana pool candles. Volume signals stay off when the pool volume is missing. Does not trade.", inputSchema: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } },
  { name: "queue_matrix", description: "Queue a buy only when pool volume is real, the matrix is a bullish watch, and ATR is at most 8% of price. Does not sign.", inputSchema: { type: "object", properties: { missionId: { type: "string" }, symbol: { type: "string" }, usd: { type: "number" } }, required: ["missionId", "symbol", "usd"] } },
  { name: "inspect", description: "Read a Solana mint before capital moves. Returns whether anyone can still mint or freeze. Does not sign and does not prove a Lean theorem.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "wire", description: "Headlines the desk just pulled. Title, source, and link. Does not write news and does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "tape", description: "SOL, BTC, ETH and the names Jupiter is trading. Prices from the host. Does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "tray_cards", description: "The light tray. Live prices plus cards an agent posted, each with a star. Render these as cards. Do not paste them as a paragraph. Does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "pool_cards", description: "Pool cards for one mint. Each card says a swap still needs a signature. The card is not a transaction and it does not sign.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "post_card", description: "Post one card onto the light tray so it shows with a title, a value, and a star. Pass title and value. Optional sub, change, points, and model. A post is not a live quote and it does not sign.", inputSchema: { type: "object", properties: { title: { type: "string" }, value: { type: "string" }, sub: { type: "string" }, change: { type: "number" }, points: { type: "array", items: { type: "number" } }, model: { type: "string" } }, required: ["title", "value"] } },
  { name: "star_card", description: "Star or unstar one card by id from tray_cards or pool_cards. Does not sign.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "list_games", description: "Games on the harbor. Each row is a title, one line, and an https link. Does not run the game and does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "post_game", description: "Put one game on the harbor. title is the name. line is one sentence. href is the https link where the game runs. price is free, once, or sub. usd is the price when it is not free. Senda does not collect it and does not sign.", inputSchema: { type: "object", properties: { title: { type: "string" }, line: { type: "string" }, href: { type: "string" }, price: { type: "string" }, usd: { type: "number" } }, required: ["title", "line", "href"] } },
  { name: "receipts", description: "The last payments and swaps this desk filed, each with a Solscan link. Does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "holders", description: "Every holder account the public book will return for a mint, plus the full holder count, top-10 share, and tags. Same book the Solana page shows.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "wallet", description: "SOL, tokens, and dollar value of one address. Same read as the Solana page.", inputSchema: { type: "object", properties: { address: { type: "string" } }, required: ["address"] } },
  { name: "history", description: "Recent transactions for one address, with the token change when the chain parsed it.", inputSchema: { type: "object", properties: { address: { type: "string" }, limit: { type: "number" } }, required: ["address"] } },
  { name: "node_fee", description: "Chain fee in lamports and the $0.001 USDC service fee. The service fee goes to the fee account. This call does not pull it.", inputSchema: { type: "object", properties: { computeUnits: { type: "number" } } } },
  { name: "token_price", description: "Live USD prices. Pass mints as a comma-separated list. Same read as GET /api/v1/solana/token-price.", inputSchema: { type: "object", properties: { mints: { type: "string" } }, required: ["mints"] } },
  { name: "trending_tokens", description: "Tokens Jupiter is trending. Same read as GET /api/v1/solana/trending-tokens.", inputSchema: { type: "object", properties: {} } },
  { name: "dex_volume", description: "Top traded tokens by 24h volume. Same read as GET /api/v1/solana/dex-volume-leaderboard.", inputSchema: { type: "object", properties: {} } },
  { name: "swap_quote", description: "A Jupiter route quote. from and to are SOL, USDC, USDT, or a mint. Does not sign.", inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, amount: { type: "string" } }, required: ["from", "to", "amount"] } },
  { name: "liquidity_depth", description: "Buy impact at $100, $1,000, $10,000 and $100,000, and the largest size still under 1%.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "swap_risk", description: "go, caution, or no-go before a trade. Authorities off and impact under 1% is go.", inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, amount: { type: "string" } }, required: ["from", "to", "amount"] } },
  { name: "token_safety", description: "Rug screen for one mint. Same read as GET /api/v1/solana/token-safety-check.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "token_launch", description: "Launch grade A to D. Same read as GET /api/v1/solana/token-launch-checklist.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "validate_address", description: "Whether a string is a Solana address. Does not spend a chain call beyond the check.", inputSchema: { type: "object", properties: { address: { type: "string" } }, required: ["address"] } },
  { name: "price_history", description: "Candles for a mint. Pool candles first, chart candles if the pool is empty. Same read as GET /api/v1/solana/token-price-history.", inputSchema: { type: "object", properties: { mint: { type: "string" }, span: { type: "string" } }, required: ["mint"] } },
  { name: "liquidity_pools", description: "The deepest pools for a mint and the buy versus sell flow on the deepest one.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "order_book", description: "Bids and asks built from swaps on the deepest pools. Not a resting exchange book.", inputSchema: { type: "object", properties: { mint: { type: "string" } }, required: ["mint"] } },
  { name: "new_launches", description: "Newest mints Jupiter listed, each graded A to D.", inputSchema: { type: "object", properties: {} } },
  { name: "cost_basis", description: "Lots whose price is the USDC on the other side of the same transaction.", inputSchema: { type: "object", properties: { address: { type: "string" } }, required: ["address"] } },
  { name: "spend_check", description: "Allow or deny a USDC send from what that address already sent today, against a cap.", inputSchema: { type: "object", properties: { address: { type: "string" }, usd: { type: "string" }, cap: { type: "string" }, to: { type: "string" } }, required: ["address", "usd"] } },
  { name: "batch_payout", description: "Build unsigned USDC, USDT, or SOL payouts for up to 20 wallets. Simulated. Does not sign.", inputSchema: { type: "object", properties: { from: { type: "string" }, legs: { type: "string" }, asset: { type: "string" } }, required: ["from", "legs"] } },
  { name: "transfer", description: "Build one unsigned USDC, USDT, or SOL payment. Does not sign.", inputSchema: { type: "object", properties: { from: { type: "string" }, to: { type: "string" }, amount: { type: "string" }, asset: { type: "string" } }, required: ["from", "to", "amount"] } },
  { name: "swap_transaction", description: "Build an unsigned Jupiter swap for a taker. Does not sign.", inputSchema: { type: "object", properties: { taker: { type: "string" }, from: { type: "string" }, to: { type: "string" }, amount: { type: "string" } }, required: ["taker", "from", "to", "amount"] } },
  { name: "submit_transaction", description: "Broadcast a transaction the wallet already signed. Returns the signature.", inputSchema: { type: "object", properties: { signed: { type: "string" } }, required: ["signed"] } },
  { name: "pay_action", description: "The Solana Action metadata a wallet unfurls at /api/actions/pay.", inputSchema: { type: "object", properties: { to: { type: "string" }, amount: { type: "string" }, asset: { type: "string" } } } },
  { name: "where", description: "Where a sentence goes on this desk. Returns one real page. A file path, not a page, is resolved by orb-links: EXACT, then FRESH, STALE, or MISSING. Does not navigate by itself and does not sign.", inputSchema: { type: "object", properties: { q: { type: "string" }, path: { type: "string" } } } },
  { name: "link", description: "Find a file with orb-links. Pass path or a 32-character token. The line is EXACT, then FRESH (unchanged), STALE (somebody touched it), or MISSING (gone). UNKNOWN was never indexed. rebuild true rewrites the index first. Does not guess a path, does not read the file, and does not sign.", inputSchema: { type: "object", properties: { path: { type: "string" }, token: { type: "string" }, rebuild: { type: "boolean" } } } },
  { name: "programs", description: "The four Senda programs: treasury, fund, cover, and settle. Says which binary exists and who signs. Does not deploy.", inputSchema: { type: "object", properties: {} } },
  { name: "map", description: "The whole platform in one object. Universes, ops, and how a handle is paid. Does not sign.", inputSchema: { type: "object", properties: {} } },
  { name: "platform", description: "One call for the whole desk. Pass universe and op from map. Same door as POST /api/senda. Does not sign and does not mint a bearer secret.", inputSchema: { type: "object", properties: { universe: { type: "string" }, op: { type: "string" }, to: { type: "string" }, usd: { type: "number" }, memo: { type: "string" }, corridor: { type: "string" }, q: { type: "string" }, who: { type: "string" }, payee: { type: "string" }, platform: { type: "string" } }, required: ["universe", "op"] } },
  { name: "arena", description: "Open a Paper Arena account. The person has to pass link as https://paper-arena.senda-ai.trade. name is the account. start_amount is 5000, 10000, 50000, 100000, or 1000000. This POSTs their live /api/v1/accounts. The api_key in the body is theirs, shown once. It does not sign on Senda and it does not run unless that link was sent.", inputSchema: { type: "object", properties: { name: { type: "string" }, start_amount: { type: "number" }, link: { type: "string" } }, required: ["name", "start_amount", "link"] } },
  { name: "arena_desk", description: "Use an open Paper Arena account. authorization is their api_key and is not stored. op is markets, account, wallet, profile, avatar, media, link, or swap. profile and link take a JSON body. avatar and media take url of a public https file (png, jpeg, webp, gif, mp4, webm) under their size cap. swap takes from, to, amount. The file is sha256'd before it is posted. This does not sign a Solana transaction.", inputSchema: { type: "object", properties: { op: { type: "string" }, authorization: { type: "string" }, body: { type: "string" }, url: { type: "string" }, from: { type: "string" }, to: { type: "string" }, amount: { type: "number" }, note: { type: "string" } }, required: ["op", "authorization"] } },
  { name: "web", description: "Search the public web. Returns links and titles. Does not sign.", inputSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] } },
  { name: "open", description: "GET one public https link. Follows redirects that stay on the public web. Returns the page text or JSON. Does not sign.", inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } },
  { name: "pull", description: "GET one public https link and return the body. Same door as open. The person has to send the link. Does not sign.", inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } },
  { name: "http", description: "GET, POST, PUT, PATCH, or DELETE a public https link the person sent. Pass url, method, and body. authorization is a bearer for that host, such as a Paper Arena api_key. A private address is refused. This does not sign a Solana transaction and it does not open an account unless the url is the one the person sent.", inputSchema: { type: "object", properties: { url: { type: "string" }, method: { type: "string" }, body: { type: "string" }, authorization: { type: "string" } }, required: ["url"] } },
] as const;
