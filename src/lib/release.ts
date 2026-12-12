/** The build users are on. Bump this when a patch is meant to be seen. */

export const RELEASE = "1.0.1";

export const RELEASE_NOTES = [
  "A chart tool places on the first tap, including next to the live price.",
  "SMA, EMA, and Bollinger stay on after the candle updates.",
  "Send keeps Private, House, Cash, Shop, and Swap on the same row.",
  "A USDC send still opens the wallet when the fee cover cannot write.",
] as const;
