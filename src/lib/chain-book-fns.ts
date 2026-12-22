/** The host book of signatures. A row is written only after the chain has seen it. */

import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { readHost, writeHost } from "@/lib/host-dir";
import { isSig, solscanTx, type ChainRow } from "@/lib/chain-book";
import { payAdmit, paySight } from "@/lib/pay-engine";

const FILE = "chain-book.json";
const SWAP = "swap-book.json";
const CAP = 2000;
const SWAP_CAP = 20000;

const Row = z.object({
  signature: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,100}$/),
  at: z.number().int().positive(),
  side: z.enum(["buy", "sell", "send"]),
  symbol: z.string().min(1).max(32),
  mint: z.string().max(64).default(""),
  usd: z.number().finite().min(0).max(1e12).default(0),
  paidUi: z.number().finite().min(0).max(1e15).optional(),
  paidAsset: z.string().max(32).optional(),
  title: z.string().max(80).optional(),
  route: z.string().max(80).optional(),
  owner: z.string().max(64).optional(),
  to: z.string().max(64).optional(),
  qty: z.number().finite().min(0).max(1e15).optional(),
  px: z.number().finite().min(0).max(1e12).optional(),
});

let tail: Promise<unknown> = Promise.resolve();

function turn<T>(job: () => Promise<T>): Promise<T> {
  const run = tail.then(job, job);
  tail = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function plain(value: string | undefined, max: number): string | undefined {
  if (!value) return undefined;
  const next = value.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
  return next || undefined;
}

function address(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new PublicKey(value).toBase58();
  } catch {
    return undefined;
  }
}

async function load(): Promise<ChainRow[]> {
  const raw = await readHost(FILE);
  if (!raw) return [];
  try {
    const rows = JSON.parse(raw) as ChainRow[];
    return Array.isArray(rows) ? rows.filter((row) => row && isSig(row.signature)) : [];
  } catch {
    return [];
  }
}

type Sight = "ok" | "err" | "miss";

async function seen(signature: string): Promise<Sight> {
  const res = await fetch("https://api.mainnet-beta.solana.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getSignatureStatuses",
      params: [[signature], { searchTransactionHistory: true }],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return "miss";
  const body = (await res.json()) as { result?: { value?: Array<{ err?: unknown; confirmationStatus?: string } | null> } };
  const row = body.result?.value?.[0];
  if (!row) return "miss";
  if (row.err) return "err";
  const status = row.confirmationStatus;
  if (status === "processed" || status === "confirmed" || status === "finalized") return "ok";
  return "miss";
}

async function readRows(file: string): Promise<ChainRow[]> {
  const raw = await readHost(file).catch(() => null);
  try {
    const parsed = raw ? (JSON.parse(raw) as ChainRow[]) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => item && isSig(item.signature)) : [];
  } catch {
    return [];
  }
}

async function keepSwap(row: ChainRow) {
  const raw = await readHost(SWAP).catch(() => null);
  let prior: ChainRow[] = [];
  try {
    const parsed = raw ? (JSON.parse(raw) as ChainRow[]) : [];
    prior = Array.isArray(parsed) ? parsed.filter((item) => item && isSig(item.signature)) : [];
  } catch {
    prior = [];
  }
  const next = [row, ...prior.filter((item) => item.signature !== row.signature)].slice(0, SWAP_CAP);
  await writeHost(SWAP, JSON.stringify(next));
}

export type DeskBook = {
  n: number;
  usd: number;
  vwap: number | null;
  bids: { price: number; size: number }[];
  asks: { price: number; size: number }[];
  note: string;
};

/** Every signed swap on this mint in the window. Price is size-weighted. A fill without a size stays in the dollar total. */
export async function deskSwaps(mint: string, startMs: number, endMs: number): Promise<DeskBook> {
  const rows = [...(await readRows(SWAP)), ...(await readRows(FILE))];
  const seen = new Set<string>();
  const mine = rows.filter((row) => {
    if (!row || seen.has(row.signature) || row.mint !== mint || row.err) return false;
    if (row.side !== "buy" && row.side !== "sell") return false;
    if (!(row.at >= startMs && row.at < endMs) || !(row.usd > 0)) return false;
    seen.add(row.signature);
    return true;
  });
  const usd = mine.reduce((sum, row) => sum + row.usd, 0);
  const sized = mine.filter((row) => (row.qty || 0) > 0);
  const qty = sized.reduce((sum, row) => sum + (row.qty || 0), 0);
  const weighted = sized.reduce((sum, row) => sum + row.usd, 0);
  const levels = new Map<string, { price: number; size: number; side: "buy" | "sell" }>();
  for (const row of sized) {
    const price = Math.round((row.px && row.px > 0 ? row.px : row.usd / (row.qty || 1)) * 1e6) / 1e6;
    const key = `${row.side}:${price}`;
    const have = levels.get(key) || { price, size: 0, side: row.side };
    have.size += row.qty || 0;
    levels.set(key, have);
  }
  const bids = [...levels.values()].filter((row) => row.side === "buy").sort((a, b) => b.size - a.size).slice(0, 6).map(({ price, size }) => ({ price, size }));
  const asks = [...levels.values()].filter((row) => row.side === "sell").sort((a, b) => b.size - a.size).slice(0, 6).map(({ price, size }) => ({ price, size }));
  return {
    n: mine.length,
    usd: Math.round(usd * 100) / 100,
    vwap: qty > 0 ? Math.round((weighted / qty) * 1e6) / 1e6 : null,
    bids,
    asks,
    note: mine.length ? "Senda swaps only. Every signed fill in this window. The price is weighted by size." : "No Senda swap on this mint in the window.",
  };
}

export async function deskPrints(mint: string): Promise<Array<{ signature: string; time: number | null; side: "buy" | "sell"; token: number; quote: number; quoteSymbol: string; price: number; usd: number }>> {
  const rows = [...(await readRows(SWAP)), ...(await readRows(FILE))];
  const seen = new Set<string>();
  const out: Array<{ signature: string; time: number | null; side: "buy" | "sell"; token: number; quote: number; quoteSymbol: string; price: number; usd: number }> = [];
  for (const row of rows) {
    if (!row || row.mint !== mint || row.err || seen.has(row.signature)) continue;
    if ((row.side !== "buy" && row.side !== "sell") || !(row.usd > 0)) continue;
    seen.add(row.signature);
    const token = row.qty && row.qty > 0 ? row.qty : 0;
    const price = row.px && row.px > 0 ? row.px : token > 0 ? row.usd / token : 0;
    out.push({
      signature: row.signature,
      time: Math.floor(row.at / 1000),
      side: row.side,
      token,
      quote: row.usd,
      quoteSymbol: "USDC",
      price,
      usd: row.usd,
    });
  }
  return out;
}

export const fileChain = createServerFn({ method: "POST" })
  .validator((input: unknown) => Row.parse(input))
  .handler(async ({ data }) =>
    turn(async () => {
      let sight = await paySight(data.signature).catch(() => "miss" as const);
      if (sight === "miss") sight = await seen(data.signature).catch(() => "miss" as const);
      if (sight === "miss") return { ok: false as const, error: "The chain has not seen that signature." };
      try {
        await payAdmit({ signature: data.signature, side: data.side, usd: data.usd, sight });
      } catch (error) {
        const line = error instanceof Error ? error.message : "";
        if (/signature|side|chain has not|amount/.test(line)) return { ok: false as const, error: line };
      }
      const prior = await load();
      const next: ChainRow = {
        signature: data.signature,
        at: data.at,
        side: data.side,
        symbol: plain(data.symbol, 32) || "SOL",
        mint: address(data.mint) || "",
        usd: data.usd,
        paidUi: data.paidUi,
        paidAsset: plain(data.paidAsset, 32),
        title: plain(data.title, 80),
        route: plain(data.route, 80),
        owner: address(data.owner),
        to: address(data.to),
        qty: data.qty && data.qty > 0 ? data.qty : undefined,
        px: data.px && data.px > 0 ? data.px : undefined,
        err: sight === "err" ? true : undefined,
      };
      const rows = [next, ...prior.filter((row) => row.signature !== data.signature)].slice(0, CAP);
      await writeHost(FILE, JSON.stringify(rows));
      if (!next.err && (next.side === "buy" || next.side === "sell") && next.mint && next.usd > 0) await keepSwap(next);
      return { ok: true as const, err: sight === "err", solscan: solscanTx(data.signature), n: rows.length };
    }),
  );

export const listChain = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ owner: z.string().max(64).optional() }).parse(input ?? {}))
  .handler(async ({ data }) => {
    const owner = address(data.owner);
    const rows = await load();
    const mine = owner ? rows.filter((row) => !row.owner || row.owner === owner) : rows;
    return mine.map((row) => ({ ...row, solscan: solscanTx(row.signature) }));
  });
