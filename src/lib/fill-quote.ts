/** One quote path for Trade, Markets, and agents. Python picks the venue. Nothing here signs. */

import { mintDecimals } from "@/lib/phantom";
import { quoteVenues } from "@/lib/quote-gate";

export type FillPreview = {
  outUi: number;
  impact: number;
  route: string;
  line: string;
  minOut: number;
  hops: number;
};

export async function previewFill(input: {
  mint: string;
  side: "buy" | "sell";
  usd: number;
  price?: number;
  symbol?: string;
}): Promise<FillPreview> {
  if (!(input.usd > 0)) throw new Error("Enter an amount.");
  if (input.mint.length < 32) throw new Error("That name has no on-chain mint.");
  const symbol = input.symbol || "the token";
  if (input.side === "buy") {
    const decided = await quoteVenues({ data: { mint: input.mint, usd: input.usd } });
    const best = decided.best;
    if (!decided.ok || !best?.venue || !(Number(best.out) > 0)) throw new Error(decided.line || "No venue quoted that size.");
    const decimals = await mintDecimals(input.mint).catch(() => 6);
    const outUi = Number(best.out) / 10 ** decimals;
    const floor = Number(best.floor || best.out) / 10 ** decimals;
    const impact = Number(best.impact) || 0;
    return {
      outUi,
      minOut: floor,
      hops: 1,
      impact,
      route: best.venue,
      line: `$${input.usd} buys ${outUi > 0 ? outUi.toPrecision(4) : "—"} ${symbol} · floor ${floor > 0 ? floor.toPrecision(4) : "—"} · ${impact.toFixed(2)}% · ${best.venue}`,
    };
  }
  const decimals = await mintDecimals(input.mint).catch(() => 6);
  const px = input.price ?? 0;
  if (!(px > 0)) throw new Error("No price, so the sell size cannot be quoted.");
  const decided = await quoteVenues({ data: { mint: input.mint, usd: input.usd, side: "sell", price: px } });
  const best = decided.best;
  if (!decided.ok || !best?.venue || !(Number(best.out) > 0)) throw new Error(decided.line || "No venue quoted that size.");
  const outUi = Number(best.out) / 1e6;
  const floor = Number(best.floor || best.out) / 1e6;
  const impact = Number(best.impact) || 0;
  return {
    outUi,
    minOut: floor,
    hops: 1,
    impact,
    route: best.venue,
    line: `Sell ~$${input.usd} ${symbol} → $${outUi.toFixed(2)} USDC · floor $${floor.toFixed(2)} · ${impact.toFixed(2)}% · ${best.venue}`,
  };
}
