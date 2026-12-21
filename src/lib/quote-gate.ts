/** A name is listed when Python picks a fill inside 1%. Jupiter being quiet is not a no. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchQuote, impactPct, USDC } from "@/lib/jup-exec";
import { quoteExact } from "@/lib/dflow";
import { quoteRaydium } from "@/lib/raydium";
import { listSolanaXStocks } from "@/lib/equities";
import { PRESTOCK_MINTS, mintDecimals } from "@/lib/phantom";

const KAMINO = "https://api.kamino.finance/kamino-market/5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua/reserves/metrics";
const RETAIL_USD = 25;
const MAX_XSTOCKS = 64;
const TTL_MS = 4 * 60 * 1000;

/** Search order only. A name still has to quote before it is listed. */
const PRIORITY = [
  "SPYx", "QQQx", "TSLAx", "NVDAx", "AAPLx", "MSFTx", "AMZNx", "GOOGLx", "METAx", "AMDx",
  "COINx", "NFLXx", "AVGOx", "HOODx", "CRCLx", "INTCx", "ORCLx", "PLTRx", "MSTRx", "JPMx",
  "Vx", "WMTx", "KOx", "PEPx", "XOMx", "JNJx", "UNHx", "TSMx", "IBMx", "CVXx",
  "LLYx", "CRMx", "PGx", "MUx", "ASMLx", "UBERx", "DISx", "GSEx", "BACx", "CMCSAx",
  "KOx", "PEPx", "GSx", "MSx", "Cx", "WFCx", "BRK.Bx", "ARMx", "SMCIx", "QCOMx",
  "ADBEx", "NOWx", "SNOWx", "ABBVx", "NVOx", "MCDx", "CMGx", "Fx", "GMx", "DEx", "HONx", "COPx", "LINx",
  "TSMx", "INTUx", "LOWx", "TGTx", "PANWx", "CMCSAx", "CSCOx", "VZx", "IWMx", "XLEx", "VTIx", "GLDx",
];

export type VerifiedAsset = {
  kind: "prestock" | "xstock";
  symbol: string;
  name: string;
  mint: string;
  impactPct: number;
  route: string;
  outAmount: string;
  usd: number;
};

export type VerifiedBook = {
  assets: VerifiedAsset[];
  tried: number;
  at: number;
  note: string;
};

let cache: VerifiedBook | null = null;
let pending: Promise<VerifiedBook> | null = null;

type VenueRow = { venue: string; out: string; impact: number; floor?: string; busy?: boolean };
type Pick = { ok?: boolean; reason?: string; line?: string; best?: { venue?: string; out?: number; impact?: number; floor?: string } };

async function pulledQuotes(mint: string, usd: number, side: "buy" | "sell" = "buy", price = 0): Promise<VenueRow[]> {
  const decimals = side === "sell" ? await mintDecimals(mint).catch(() => 6) : 6;
  const amount = side === "sell" ? (price > 0 ? Math.max(1, Math.round((usd / price) * 10 ** decimals)) : 0) : Math.max(1, Math.round(usd * 1e6));
  if (!(amount > 0)) return [];
  const inputMint = side === "buy" ? USDC : mint;
  const outputMint = side === "buy" ? mint : USDC;
  const jupTask = side === "buy"
    ? fetchQuote(mint, usd, "buy").catch(() => ({ error: "Jupiter did not answer." }) as const)
    : import("@/lib/jup-sign").then(({ quoteRoute }) =>
        quoteRoute({ inputMint: mint, outputMint: USDC, amountRaw: amount, outDecimals: 6, maxImpact: 1 })
          .then((q) => ({ outAmount: q.outAmount, otherAmountThreshold: q.otherAmountThreshold || q.outAmount, impact: Math.abs(q.impact) }))
          .catch((error: unknown) => ({ error: error instanceof Error ? error.message : "Jupiter did not answer." })),
      );
  const [jup, ray, flow] = await Promise.all([
    jupTask,
    quoteRaydium({ inputMint, outputMint, amount }).catch(() => ({ ok: false as const, reason: "Raydium did not answer." })),
    quoteExact({ inputMint, outputMint, amount }).catch(() => ({ ok: false as const, reason: "DFlow did not answer." })),
  ]);
  const rows: VenueRow[] = [];
  if ("outAmount" in jup && jup.outAmount) {
    const impact = "impact" in jup ? jup.impact : impactPct(jup);
    rows.push({ venue: "Jupiter", out: String(jup.outAmount), impact, floor: jup.otherAmountThreshold });
  } else {
    const err = "error" in jup ? jup.error : "Jupiter did not answer.";
    rows.push({ venue: "Jupiter", out: "0", impact: 0, busy: /busy|429/i.test(err) });
  }
  if ("ok" in ray && ray.ok && ray.outAmount) {
    rows.push({ venue: "Raydium", out: String(ray.outAmount), impact: Math.abs(Number(ray.priceImpactPct) || 0), floor: ray.otherAmountThreshold });
  } else {
    const reason = "ok" in ray && !ray.ok ? ray.reason : "Raydium did not answer.";
    rows.push({ venue: "Raydium", out: "0", impact: 0, busy: /429|busy/i.test(reason) });
  }
  if ("ok" in flow && flow.ok && flow.outAmount) {
    rows.push({ venue: "DFlow", out: String(flow.outAmount), impact: Math.abs(Number(flow.priceImpactPct) || 0), floor: flow.otherAmountThreshold });
  } else {
    const reason = "ok" in flow && !flow.ok ? flow.reason : "DFlow did not answer.";
    rows.push({ venue: "DFlow", out: "0", impact: 0, busy: /429|busy/i.test(reason) });
  }
  return rows;
}

async function pickQuotes(rows: VenueRow[]): Promise<Pick> {
  const { pyJson } = await import("@/lib/host-engine");
  return (await pyJson("senda_route", JSON.stringify({ quotes: rows }))) as Pick;
}

async function quoteMint(kind: VerifiedAsset["kind"], symbol: string, name: string, mint: string): Promise<VerifiedAsset | "retry" | null> {
  const rows = await pulledQuotes(mint, RETAIL_USD);
  let decided: Pick;
  try {
    decided = await pickQuotes(rows);
  } catch {
    return rows.some((row) => row.busy) ? "retry" : null;
  }
  const best = decided.best;
  if (!decided.ok || !best?.venue || !(Number(best.out) > 0)) return decided.reason === "busy" ? "retry" : null;
  return {
    kind,
    symbol,
    name,
    mint,
    impactPct: Number(best.impact) || 0,
    route: best.venue,
    outAmount: String(best.out),
    usd: RETAIL_USD,
  };
}

type Candidate = { symbol: string; name: string; mint: string };

async function priorityCandidates(): Promise<Candidate[]> {
  const byMint = new Map<string, Candidate>();
  try {
    const listed = await listSolanaXStocks();
    const want = new Set(PRIORITY);
    for (const row of listed) {
      if (!want.has(row.symbol) || row.halted) continue;
      byMint.set(row.mint, { symbol: row.symbol, name: row.name, mint: row.mint });
    }
  } catch {
    /* The quote list can still use Kamino. */
  }
  try {
    const res = await fetch(KAMINO, { headers: { accept: "application/json", "user-agent": "Senda/1.0" } });
    if (res.ok) {
      const metrics = (await res.json()) as Array<{ liquidityToken?: string; liquidityTokenMint?: string }>;
      for (const row of metrics) {
        const symbol = row.liquidityToken || "";
        const mint = row.liquidityTokenMint || "";
        if (!symbol.endsWith("x") || mint.length < 32 || byMint.has(mint)) continue;
        if (!PRIORITY.includes(symbol)) continue;
        byMint.set(mint, { symbol, name: symbol, mint });
      }
    }
  } catch {
    /* Kamino is only a hint. The quote still decides. */
  }
  return [...byMint.values()].sort((a, b) => {
    const ai = PRIORITY.indexOf(a.symbol);
    const bi = PRIORITY.indexOf(b.symbol);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
}

async function build(): Promise<VerifiedBook> {
  const assets: VerifiedAsset[] = [];
  const seen = new Set<string>();
  let tried = 0;
  const deadline = Date.now() + 45_000;
  const prePromise = Promise.all(
    PRESTOCK_MINTS.map(async ([symbol, mint]) => {
      tried += 1;
      seen.add(mint);
      const row = await quoteMint("prestock", symbol, symbol, mint);
      return row === "retry" ? null : row;
    }),
  );
  const candidates = await priorityCandidates();
  const pre = await prePromise;
  for (const row of pre) if (row) assets.push(row);

  const retry: Candidate[] = [];
  for (let i = 0; i < candidates.length && assets.filter((a) => a.kind === "xstock").length < MAX_XSTOCKS && Date.now() < deadline; i += 4) {
    const slice = candidates.slice(i, i + 4).filter((c) => !seen.has(c.mint));
    for (const c of slice) seen.add(c.mint);
    tried += slice.length;
    const quoted = await Promise.all(slice.map((c) => quoteMint("xstock", c.symbol, c.name, c.mint)));
    quoted.forEach((row, idx) => {
      const item = slice[idx];
      if (row === "retry" && item) retry.push(item);
      else if (row && row !== "retry" && assets.filter((a) => a.kind === "xstock").length < MAX_XSTOCKS) assets.push(row);
    });
  }
  for (let pass = 0; pass < 2 && retry.length && assets.filter((a) => a.kind === "xstock").length < MAX_XSTOCKS && Date.now() < deadline; pass += 1) {
    await new Promise((r) => setTimeout(r, 700));
    const pending = retry.splice(0, retry.length);
    for (let i = 0; i < pending.length && assets.filter((a) => a.kind === "xstock").length < MAX_XSTOCKS; i += 2) {
      const slice = pending.slice(i, i + 2);
      tried += slice.length;
      const quoted = await Promise.all(slice.map((c) => quoteMint("xstock", c.symbol, c.name, c.mint)));
      quoted.forEach((row, idx) => {
        const item = slice[idx];
        if (row === "retry" && item) retry.push(item);
        else if (row && row !== "retry" && assets.filter((a) => a.kind === "xstock").length < MAX_XSTOCKS) assets.push(row);
      });
    }
  }

  const xCount = assets.filter((a) => a.kind === "xstock").length;
  let note = xCount > 0 ? `${xCount} names filled $25 inside 1%.` : "No asked venue filled $25 inside 1%.";
  try {
    const { pyJson } = await import("@/lib/host-engine");
    const said = (await pyJson("senda_route", JSON.stringify({ filled: assets.length }))) as { line?: string };
    if (said.line) note = said.line;
  } catch {
    /* the count above still stands */
  }
  const book: VerifiedBook = { assets, tried, at: Date.now(), note };
  cache = book;
  return book;
}

export function loadVerified(): Promise<VerifiedBook> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache);
  if (!pending) {
    pending = build().finally(() => {
      pending = null;
    });
  }
  return pending;
}

export const getVerifiedAssets = createServerFn({ method: "GET" }).handler(async () => loadVerified());

/** One size, every venue that can quote without a taker. Python picks. Nothing signs. */
export const quoteVenues = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        mint: z.string().min(32).max(48),
        usd: z.number().positive().max(5000),
        side: z.enum(["buy", "sell"]).optional(),
        price: z.number().nonnegative().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const rows = await pulledQuotes(data.mint, data.usd, data.side ?? "buy", data.price ?? 0);
    return pickQuotes(rows);
  });
