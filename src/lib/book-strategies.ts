/** A signal is not a fill. The rank uses the mark, the pool, and the day. */

import type { HouseListing } from "@/lib/sol-house";
import { BOOK_BROKEN, BOOK_DISCOUNT, BOOK_KNIFE, BOOK_MIN_POOL, BOOK_NOISE } from "./desk-protocol.ts";

export const DISCOUNT = -BOOK_DISCOUNT;
export const RICH = BOOK_DISCOUNT;
/** Inside half a percent, the last and the mark are the same trade. */
export const NOISE = BOOK_NOISE;
/** Further than this, the mark is wrong. It is not an edge. */
export const BROKEN = BOOK_BROKEN;
/** A pool under this cannot take a $1 clip without moving itself. */
export const MIN_POOL = BOOK_MIN_POOL;
/** A discount on a name already down this far is a falling knife. */
export const KNIFE = BOOK_KNIFE;

export type BookRow = {
  symbol: string;
  mint: string;
  last: number;
  premium: number | null;
  liquidity: number;
  change24h: number | null;
};

export type BookSignal = {
  symbol: string;
  mint: string;
  side: "buy" | "sell";
  why: "discount" | "rich";
  premium: number;
  last: number;
  liquidity: number;
  score: number;
  usd: number;
  line: string;
};

function depth(liquidity: number): number {
  return Math.log10(Math.max(liquidity, 10)) ** 2;
}

/** Wider gap in a deeper pool scores higher. A buy into an 8% down day is cut. */
export function scoreSignal(premium: number, liquidity: number, change: number | null, side: "buy" | "sell"): number {
  const edge = Math.min(Math.abs(premium), BROKEN) * 100;
  let score = edge * depth(liquidity);
  if (side === "buy" && change != null && change <= KNIFE) score *= 0.4;
  if (side === "sell" && change != null && change >= 0.08) score *= 1.15;
  return Math.round(score * 100) / 100;
}

/** 0.4% of the pool at a 2% gap, up to 0.8% when the gap is 8%. Never over the cap. */
export function algoSize(liquidity: number, premium: number, cap: number): number {
  const limit = Math.min(5000, Math.max(0, cap));
  if (!(liquidity > 0) || !(limit >= 1)) return 0;
  const extra = Math.min(1, Math.max(0, (Math.abs(premium) - Math.abs(DISCOUNT)) / 0.06));
  const room = liquidity * (0.004 + 0.004 * extra);
  const usd = Math.floor(Math.min(limit, room));
  return usd >= 1 ? usd : 0;
}

function lineOf(row: BookRow, side: "buy" | "sell", usd: number): string {
  const gap = `${(row.premium ?? 0) >= 0 ? "+" : ""}${((row.premium ?? 0) * 100).toFixed(1)}%`;
  const day = row.change24h == null ? "" : ` Day ${(row.change24h * 100).toFixed(1)}%.`;
  const knife = side === "buy" && row.change24h != null && row.change24h <= KNIFE ? " The day is already down, so the size is cut." : "";
  return `${row.symbol} is ${gap} versus the mark. Pool $${Math.round(row.liquidity).toLocaleString("en-US")}. Size $${usd}.${day}${knife}`;
}

export function rankBook(rows: BookRow[], cap = 25): BookSignal[] {
  const live = rows.filter(
    (row) =>
      row.mint.length >= 32 &&
      row.last > 0 &&
      row.premium != null &&
      Math.abs(row.premium) >= Math.abs(DISCOUNT) &&
      Math.abs(row.premium) <= BROKEN &&
      row.liquidity >= MIN_POOL,
  );
  const out: BookSignal[] = [];
  for (const row of live) {
    const premium = row.premium ?? 0;
    const side: "buy" | "sell" = premium <= DISCOUNT ? "buy" : "sell";
    if (side === "sell" && premium < RICH) continue;
    const usd = algoSize(row.liquidity, premium, cap);
    if (!(usd >= 1)) continue;
    out.push({
      symbol: row.symbol,
      mint: row.mint,
      side,
      why: side === "buy" ? "discount" : "rich",
      premium,
      last: row.last,
      liquidity: row.liquidity,
      score: scoreSignal(premium, row.liquidity, row.change24h, side),
      usd,
      line: lineOf(row, side, usd),
    });
  }
  const buys = out.filter((row) => row.side === "buy").sort((a, b) => b.score - a.score).slice(0, 4);
  const sells = out.filter((row) => row.side === "sell").sort((a, b) => b.score - a.score).slice(0, 4);
  return [...buys, ...sells];
}

export function bookSignals(names: HouseListing[], cap = 25): BookSignal[] {
  return rankBook(
    names.map((row) => ({
      symbol: row.symbol,
      mint: row.mint,
      last: row.last,
      premium: row.premium,
      liquidity: row.liquidity,
      change24h: row.change24h,
    })),
    cap,
  );
}

export function sized(usd: number, cap: number): number {
  if (!(usd > 0)) return 0;
  if (!(cap > 0)) return usd;
  return Math.min(usd, cap);
}
