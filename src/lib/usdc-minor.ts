/** Stripe's USDC minor unit. One dollar is 1_000_000. */

export function usdcValue(usd: number): number {
  const n = Math.round(usd * 100) / 100;
  if (!(n >= 1) || n > 10_000) throw new Error("A Stripe USDC payout is $1 to $10,000.");
  return Math.round(n * 1_000_000);
}
