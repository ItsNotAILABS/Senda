/** Liquify ranks the lane. The larger raw output is the one a later sign prefers. */

import { liquifyCompare } from "@/lib/liquify-compare";

function units(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return "no amount";
  return (n / 1e6).toLocaleString("en-US", { maximumFractionDigits: 4 });
}

/** A sentence an agent can say. Nothing here signs. */
export async function laneLine(mint: string, symbol: string, usd: number, side: "buy" | "sell"): Promise<string> {
  const book = await liquifyCompare(mint, usd, side);
  const lines = book.routes.map((row) => `${row.venue === "jupiter" ? "Jupiter" : "Raydium"} ${units(row.outAmount)} via ${row.router}`);
  const missed = book.rejected.map((row) => row.replace("jupiter:", "Jupiter:").replace("raydium:", "Raydium:"));
  const best = book.best;
  const pick = !best
    ? "Neither book quoted. Nothing to sign."
    : best.venue === "raydium"
      ? "Liquify ranks Raydium first. The sign uses Raydium."
      : "Liquify ranks Jupiter first. The sign uses Jupiter.";
  return [`${side} $${usd} of ${symbol}`, ...lines, ...missed, pick, "A rank is not a fill."].join("\n");
}
