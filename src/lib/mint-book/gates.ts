/** Admission gates for the mint lease. A list proposes. These three decide. */

export const SOURCES = ["jupiter", "coingecko", "spl", "raydium", "orca"] as const;
export type SourceId = (typeof SOURCES)[number];

export const SOURCE_BIT: Record<SourceId, number> = {
  jupiter: 1,
  coingecko: 2,
  spl: 4,
  raydium: 8,
  orca: 16,
};

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function sourceNames(mask: number): SourceId[] {
  return SOURCES.filter((id) => mask & SOURCE_BIT[id]);
}

export function saneMint(mint: string): boolean {
  return MINT.test(mint);
}

/** Non-empty name and symbol, integer decimals from 0 through 18. */
export function saneMeta(row: { symbol: string; name: string; decimals: number | null }): boolean {
  const symbol = row.symbol.trim();
  const name = row.name.trim();
  if (!symbol || !name || symbol.length > 20) return false;
  if (row.decimals == null || !Number.isInteger(row.decimals)) return false;
  return row.decimals >= 0 && row.decimals <= 18;
}

export function priceAdmits(usd: number): boolean {
  return Number.isFinite(usd) && usd > 0;
}

/** Jupiter sends a fraction at or under 1, and a percent when the number is already above 1. */
export function impactPercent(raw: number): number {
  const n = Math.abs(Number(raw) || 0);
  return n > 1 ? n : n * 100;
}

/** Buy quote only. A sell quote is not an admission. Output must be positive. Impact at most 10%. */
export function buyAdmits(outRaw: string, impactRaw: number): boolean {
  let out = 0n;
  try {
    out = BigInt(outRaw || "0");
  } catch {
    return false;
  }
  if (out <= 0n) return false;
  const impact = impactPercent(impactRaw);
  return Number.isFinite(impact) && impact <= 10;
}

export function leaseReason(code: 1 | 2 | 3 | 4): string {
  if (code === 1) return "Admitted";
  if (code === 2) return "No live price";
  if (code === 3) return "Buy quote did not return";
  return "Buy impact over 10%";
}
