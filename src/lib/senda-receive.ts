/** Account 2 cash on Robinhood. Mainnet USDC. Not the SOL address, and not the devnet deploy key. */
export const SENDA_USDC = "BzRXEFVkvjXTWdRxuVT6HpGEuToJA7C4C3XpD3C5wJMA";

/** Account 2 Solana. SOL only. Tips land here because this account can hold SOL. USDC does not. */
export const SENDA_SOL = "AWqmmqS9GKRrkiBqWzhK8GgmLcBfUvqYy8JpwsRTrvD6";

/** One 0x covers Ethereum, Base, BNB, Polygon, and the other EVM rows. Empty until the full address is pasted. */
export const SENDA_EVM = "";

/** Bitcoin receive addresses from Account 2. Empty until the full strings are pasted. */
export const SENDA_BTC_TAPROOT = "";
export const SENDA_BTC_SEGWIT = "";

/** Corridor USDC. An explicit HOUSE_USDC_ADDRESS overrides. Empty uses Account 2 cash. */
export function corridorUsdc(): string {
  const raw = typeof process !== "undefined" ? process.env.HOUSE_USDC_ADDRESS?.trim() || "" : "";
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(raw) ? raw : SENDA_USDC;
}
