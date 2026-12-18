/** SOL counted in dollars. Five cents of slack covers a price tick. Under that, the login does not open. */

export function solCovers(gainedLamports: bigint, priceUsd: number, usd: number): boolean {
  if (gainedLamports <= 0n || !(priceUsd > 0) || !(usd > 0)) return false;
  const value = (Number(gainedLamports) / 1_000_000_000) * priceUsd;
  return value + 0.05 >= usd;
}

/** Round up so the signed SOL is at least the dollars at this price. */
export function solForUsd(usd: number, priceUsd: number): number {
  if (!(usd > 0) || !(priceUsd > 0)) return 0;
  return Math.ceil((usd / priceUsd) * 1_000_000) / 1_000_000;
}
