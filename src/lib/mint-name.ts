/** The name of a mint. The book first. Jupiter if the book does not have it. Never the word Token. */

import { swapCoin } from "@/lib/swap-book";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";

export function knownSymbol(mint: string): string {
  if (!mint) return "";
  if (mint === USDC) return "USDC";
  if (mint === SOL) return "SOL";
  return swapCoin(mint)?.symbol || "";
}

export function realSymbol(value: string | undefined): string {
  const text = (value || "").trim();
  if (!text || text.toLowerCase() === "token") return "";
  return text;
}

export async function pullSymbol(mint: string): Promise<string> {
  const known = knownSymbol(mint);
  if (known) return known;
  try {
    const url = `https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return "";
    const rows = (await res.json()) as Array<{ id?: string; symbol?: string }>;
    const hit = Array.isArray(rows) ? rows.find((row) => row.id === mint) : undefined;
    return realSymbol(hit?.symbol).slice(0, 16);
  } catch {
    return "";
  }
}
