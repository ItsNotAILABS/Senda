/** A pass over a book already in memory. No quote, no signature. Same rank as the book. */

import { rankBook } from "@/lib/book-strategies";

export type BotName = {
  symbol: string;
  mint: string;
  last: number;
  mark: number;
  liquidity?: number;
  change24h?: number | null;
};

export type BotHit = BotName & { bps: number; line: string };

/** Best discount, best rich name, and the largest day move that is neither. */
export function readBook(rows: BotName[]): { cheap: BotHit | null; rich: BotHit | null; moved: BotHit | null } {
  const ranked = rankBook(
    rows.map((row) => ({
      symbol: row.symbol,
      mint: row.mint,
      last: row.last,
      premium: row.mark > 0 && row.last > 0 ? (row.last - row.mark) / row.mark : null,
      liquidity: row.liquidity ?? 0,
      change24h: row.change24h ?? null,
    })),
  );
  const asHit = (row: (typeof ranked)[number]): BotHit => ({
    symbol: row.symbol,
    mint: row.mint,
    last: row.last,
    mark: row.last / (1 + row.premium),
    liquidity: row.liquidity,
    change24h: null,
    bps: Math.round(row.premium * 10_000),
    line: row.line,
  });
  const cheap = ranked.find((row) => row.side === "buy");
  const rich = ranked.find((row) => row.side === "sell");
  const used = new Set([cheap?.mint, rich?.mint]);
  const moved = [...rows]
    .filter((row) => !used.has(row.mint) && (row.liquidity ?? 0) >= 2_000 && row.change24h != null && Math.abs(row.change24h) >= 0.03 && row.last > 0)
    .sort((a, b) => Math.abs(b.change24h ?? 0) - Math.abs(a.change24h ?? 0))[0];
  const movedHit: BotHit | null = moved
    ? {
        ...moved,
        liquidity: moved.liquidity ?? 0,
        change24h: moved.change24h ?? null,
        bps: Math.round((moved.change24h ?? 0) * 10_000),
        line: `${moved.symbol} moved ${((moved.change24h ?? 0) * 100).toFixed(1)}% today. Not a mark trade.`,
      }
    : null;
  return { cheap: cheap ? asHit(cheap) : null, rich: rich ? asHit(rich) : null, moved: movedHit };
}
