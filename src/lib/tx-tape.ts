/** Recent swaps on the deepest Solana pools, read from the chain. Not a resting book. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chainRpc } from "@/lib/phantom";
import { cachedJson } from "@/lib/net-cache";
import { judgeBook, type BookCall } from "@/lib/book-engine";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";

export type ChainPrint = {
  signature: string;
  time: number | null;
  side: "buy" | "sell";
  token: number;
  quote: number;
  quoteSymbol: string;
  price: number;
  usd: number;
};

export type BookRow = { price: number; size: number; usd: number; total: number };

export type PrintBook = {
  mint: string;
  pool: string;
  dex: string;
  prints: ChainPrint[];
  usd: number;
  bids: BookRow[];
  asks: BookRow[];
  lastPrice: number;
  spread: number;
  ageSec: number | null;
  call: BookCall;
  note: string;
};

type Bal = {
  mint?: string;
  owner?: string;
  accountIndex?: number;
  uiTokenAmount?: { uiAmount?: number | null; uiAmountString?: string };
};

type PoolHit = { pool: string; dex: string; quote: string };

const memory = new Map<string, { at: number; busy: boolean; prints: ChainPrint[]; pool: string; dex: string; quote: string; sol: number; pools: PoolHit[] }>();

function ui(row: Bal): number {
  const t = row.uiTokenAmount;
  if (!t) return 0;
  if (typeof t.uiAmount === "number" && Number.isFinite(t.uiAmount)) return t.uiAmount;
  const n = Number(t.uiAmountString);
  return Number.isFinite(n) ? n : 0;
}

function deltas(pre: Bal[], post: Bal[], mint: string): Map<string, number> {
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  const add = (map: Map<string, number>, rows: Bal[]) => {
    for (const row of rows) {
      if (row.mint !== mint) continue;
      const key = row.owner || `i${row.accountIndex ?? 0}`;
      map.set(key, (map.get(key) || 0) + ui(row));
    }
  };
  add(before, pre);
  add(after, post);
  const out = new Map<string, number>();
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    out.set(key, (after.get(key) || 0) - (before.get(key) || 0));
  }
  return out;
}

async function solUsd(): Promise<number> {
  const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${SOL}`, 20_000);
  if (!r.ok) return 0;
  return Number((r.body as Record<string, { usdPrice?: number }>)[SOL]?.usdPrice) || 0;
}

async function poolsOf(mint: string): Promise<PoolHit[]> {
  const r = await cachedJson(`https://api.dexscreener.com/latest/dex/tokens/${mint}`, 60_000, {
    headers: { accept: "application/json", "user-agent": "Senda" },
  });
  if (!r.ok) return [];
  const pairs = ((r.body as { pairs?: Array<{ chainId?: string; pairAddress?: string; dexId?: string; baseToken?: { address?: string }; quoteToken?: { address?: string }; liquidity?: { usd?: number } }> }).pairs || [])
    .filter((p) => p.chainId === "solana" && p.pairAddress)
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  const out: PoolHit[] = [];
  const seen = new Set<string>();
  for (const top of pairs) {
    const pool = top.pairAddress || "";
    if (!pool || seen.has(pool)) continue;
    seen.add(pool);
    const raw = top.quoteToken?.address === mint ? top.baseToken?.address || "" : top.quoteToken?.address || "";
    out.push({ pool, dex: top.dexId || "pool", quote: raw === USDC || raw === SOL ? raw : USDC });
    if (out.length === 3) break;
  }
  return out;
}

function empty(mint: string, note: string): PrintBook {
  return {
    mint,
    pool: "",
    dex: "",
    prints: [],
    usd: 0,
    bids: [],
    asks: [],
    lastPrice: 0,
    spread: 0,
    ageSec: null,
    call: judgeBook({ bids: [], asks: [], lastPrice: 0, spread: 0, prints: [] }),
    note,
  };
}

function bucket(price: number): number {
  const tick = price >= 1000 ? 0.1 : price >= 100 ? 0.01 : price >= 1 ? 0.001 : price >= 0.01 ? 0.0001 : 0;
  if (!tick) return Number(price.toPrecision(4));
  return Math.round(price / tick) * tick;
}

function ladder(rows: ChainPrint[], side: "buy" | "sell"): BookRow[] {
  const bags = new Map<number, { size: number; usd: number }>();
  for (const row of rows) {
    if (row.side !== side || !(row.price > 0)) continue;
    const price = bucket(row.price);
    const cur = bags.get(price) || { size: 0, usd: 0 };
    cur.size += row.token;
    cur.usd += row.usd;
    bags.set(price, cur);
  }
  const ordered = [...bags.entries()].sort((a, b) => (side === "buy" ? b[0] - a[0] : a[0] - b[0]));
  let total = 0;
  return ordered.map(([price, row]) => {
    total += row.size;
    return { price, size: row.size, usd: row.usd, total };
  });
}

function keptPrints(prints: ChainPrint[]): ChainPrint[] {
  const priced = prints.filter((row) => row.price > 0 && row.usd >= 5);
  const pool = priced.length >= 3 ? priced : prints.filter((row) => row.price > 0);
  if (pool.length < 3) return pool;
  const sorted = pool.map((row) => row.price).sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)];
  if (!(mid > 0)) return pool;
  const band = mid > 0.2 && mid < 5 ? 0.015 : 0.12;
  const next = pool.filter((row) => Math.abs(row.price - mid) / mid <= band);
  return next.length ? next : pool;
}

function shape(mint: string, slot: { prints: ChainPrint[]; pool: string; dex: string }): PrintBook {
  const prints = slot.prints;
  const priced = prints.filter((row) => row.price > 0 && row.usd > 0);
  const bids = ladder(priced, "buy");
  const asks = ladder(priced, "sell");
  const inside = keptPrints(prints);
  const quoteBids = ladder(inside, "buy");
  const quoteAsks = ladder(inside, "sell");
  const bestBid = quoteBids[0]?.price || 0;
  const bestAsk = quoteAsks[0]?.price || 0;
  const newest = prints.reduce((n, row) => (row.time && row.time > n ? row.time : n), 0);
  const draft = {
    bids: quoteBids,
    asks: quoteAsks,
    lastPrice: prints.find((row) => row.price > 0)?.price || 0,
    spread: bestBid > 0 && bestAsk > bestBid ? bestAsk - bestBid : 0,
    prints,
  };
  return {
    mint,
    pool: slot.pool,
    dex: slot.dex,
    prints: prints.slice(0, 12),
    usd: priced.reduce((s, row) => s + row.usd, 0),
    bids,
    asks,
    lastPrice: draft.lastPrice,
    spread: draft.spread,
    ageSec: newest ? Math.max(0, Math.round(Date.now() / 1000 - newest)) : null,
    call: judgeBook(draft),
    note: priced.length ? `${slot.dex || "Senda"} · ${priced.length} fills. The dollars are the size. A print far from the middle does not move the mid.` : "Waiting on the next swap.",
  };
}

async function readSwap(
  signature: string,
  blockTime: number | null,
  mint: string,
  quoteMint: string,
  sol: number,
): Promise<ChainPrint | null> {
  const tx = (await chainRpc("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]).catch(() => null)) as {
    blockTime?: number | null;
    meta?: { err?: unknown; preTokenBalances?: Bal[]; postTokenBalances?: Bal[] };
  } | null;
  if (!tx?.meta || tx.meta.err) return null;
  const pre = tx.meta.preTokenBalances || [];
  const post = tx.meta.postTokenBalances || [];
  const tokenD = deltas(pre, post, mint);
  const quoteD = deltas(pre, post, quoteMint);
  const both = [...tokenD.entries()]
    .map(([owner, token]) => ({ owner, token, quote: quoteD.get(owner) || 0 }))
    .filter((item) => Math.abs(item.token) > 0 && Math.abs(item.quote) > 0)
    .sort((a, b) => Math.abs(a.token) - Math.abs(b.token));
  const taker = both[0];
  if (!taker) return null;
  const token = Math.abs(taker.token);
  const quote = Math.abs(taker.quote);
  if (!(token > 0) || !(quote > 0)) return null;
  const price = quoteMint === USDC ? quote / token : sol > 0 ? (quote * sol) / token : quote / token;
  const usd = quoteMint === USDC ? quote : sol > 0 ? quote * sol : 0;
  return {
    signature,
    time: tx.blockTime ?? blockTime,
    side: taker.token > 0 ? "buy" : "sell",
    token,
    quote,
    quoteSymbol: quoteMint === USDC ? "USDC" : "SOL",
    price,
    usd,
  };
}

export async function readBook(mint: string): Promise<PrintBook> {
    let slot = memory.get(mint);
    if (!slot) {
      slot = { at: 0, busy: false, prints: [], pool: "", dex: "", quote: "", sol: 0, pools: [] };
      memory.set(mint, slot);
    }
    if (slot.busy || (slot.at > 0 && Date.now() - slot.at < 1_500)) {
      return slot.prints.length ? shape(mint, slot) : empty(mint, slot.pool ? "Reading the next swaps." : "No Solana pool for this mint.");
    }

    slot.busy = true;
    try {
      if (!slot.pools.length) {
        const found = await poolsOf(mint).catch(() => []);
        if (!found.length) return empty(mint, "No Solana pool for this mint.");
        slot.pools = found;
        slot.pool = found[0].pool;
        slot.dex = [...new Set(found.map((row) => row.dex))].join(" · ");
        slot.quote = found[0].quote;
      }
      if (slot.pools.some((row) => row.quote === SOL) && !(slot.sol > 0)) slot.sol = await solUsd().catch(() => 0);
      const known = new Set(slot.prints.map((row) => row.signature));
      const take = slot.prints.length ? 3 : 8;
      const lists = await Promise.all(
        slot.pools.map((pool) =>
          chainRpc("getSignaturesForAddress", [pool.pool, { limit: 20 }]).catch(() => []) as Promise<Array<{ signature?: string; blockTime?: number | null; err?: unknown }>>,
        ),
      );
      const jobs: Promise<ChainPrint | null>[] = [];
      lists.forEach((listed, i) => {
        const pool = slot!.pools[i];
        const next = (Array.isArray(listed) ? listed : []).filter((row) => row.signature && !row.err && !known.has(row.signature || "")).slice(0, take);
        for (const row of next) jobs.push(readSwap(row.signature || "", row.blockTime ?? null, mint, pool.quote, slot!.sol));
      });
      const parsed = await Promise.all(jobs);
      const added = parsed.filter((row): row is ChainPrint => Boolean(row));
      if (added.length) slot.prints = [...added, ...slot.prints].filter((row, i, all) => all.findIndex((other) => other.signature === row.signature) === i).slice(0, 96);
    } catch {
      /* keep the last book */
    } finally {
      slot.at = Date.now();
      slot.busy = false;
    }
    try {
      const { deskPrints } = await import("@/lib/chain-book-fns");
      const own = await deskPrints(mint);
      if (own.length) {
        const seen = new Set(slot.prints.map((row) => row.signature));
        const extra = own.filter((row) => !seen.has(row.signature));
        if (extra.length) slot.prints = [...extra, ...slot.prints];
      }
    } catch {
      /* the pool book still stands */
    }
    if (!slot.prints.length) {
      const book = empty(mint, "No decoded swaps on this pool yet.");
      book.pool = slot.pool;
      book.dex = slot.dex;
      return book;
    }
    return shape(mint, slot);
}

export const loadPrints = createServerFn({ method: "POST" })
  .validator(z.object({ mint: z.string().min(32).max(48) }))
  .handler(async ({ data }) => readBook(data.mint));
