/** Server-side Jupiter admission. No execution or pricing authority. Python retains a parity reference. */
import type { LeverageIntent, LeverageQuote } from "./leverage-review.ts";

type Intent = LeverageIntent & { maxLeverage: 20 | 50 };
const MICRO = 1_000_000n;
const SCALE = 1_000_000_000_000n;
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const MAX_QUOTE = BigInt(Number.MAX_SAFE_INTEGER);

function fixed(value: unknown): bigint {
  if (typeof value !== "number" && typeof value !== "string") throw new Error("A leverage amount is not a finite decimal.");
  const match = /^([0-9]{1,20})(?:\.([0-9]{1,12}))?$/.exec(String(value));
  if (!match || match[0] !== String(value)) throw new Error("A leverage amount is not a finite decimal.");
  return BigInt(match[1]) * SCALE + BigInt((match[2] ?? "").padEnd(12, "0"));
}

function publicKey(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 32 || value.length > 44) return false;
  let decoded = 0n;
  for (const c of value) {
    const digit = BASE58.indexOf(c);
    if (digit < 0) return false;
    decoded = decoded * 58n + BigInt(digit);
  }
  let bytes = 0;
  for (; decoded; decoded >>= 8n) bytes++;
  return bytes + (value.match(/^1*/)?.[0].length ?? 0) === 32;
}

function raw(value: unknown): bigint {
  if (typeof value !== "string" || !/^[0-9]{1,16}$/.test(value) || /\s/.test(value)) {
    throw new Error("Jupiter did not return a valid micro-dollar value.");
  }
  const result = BigInt(value);
  if (result > MAX_QUOTE) throw new Error("Jupiter returned an out-of-range quote.");
  return result;
}

export function leverageInput(intent: Intent): Record<string, string> {
  const {owner, asset, side, maxLeverage: cap} = intent;
  if (!publicKey(owner) || !["SOL", "ETH", "BTC"].includes(asset) || !["long", "short"].includes(side)) {
    throw new Error("Choose a supported SOL, ETH or BTC perp and a valid Solana wallet.");
  }
  const collateral = fixed(intent.collateral);
  const leverage = fixed(intent.leverage);
  if (cap !== 20 && cap !== 50) throw new Error("This leverage desk is not supported.");
  if (collateral < 10n*SCALE || collateral > 5000n*SCALE || collateral % MICRO !== 0n) {
    throw new Error("Use $10 to $5,000 USDC with no more than six decimal places.");
  }
  if (leverage < SCALE*11n/10n || leverage > BigInt(cap)*SCALE || leverage % (SCALE/10n) !== 0n) {
    throw new Error(`Use 1.1× to ${cap}× with one decimal place.`);
  }
  const tenths = leverage / (SCALE/10n);
  return {walletAddress: owner, asset, side, inputToken: "USDC",
          inputTokenAmount: String(collateral/MICRO), leverage: `${tenths/10n}.${tenths%10n}`, maxSlippageBps: "100"};
}

export function leverageQuote(intent: Intent, value: unknown): LeverageQuote {
  const input = leverageInput(intent);
  if (!value || typeof value !== "object" || Array.isArray(value) || (value as Record<string, unknown>).side !== input.side) {
    throw new Error("Jupiter did not return the requested side.");
  }
  const quote = value as Record<string, unknown>;
  const entry = raw(quote.averagePriceUsd);
  const liq = raw(quote.liquidationPriceUsd);
  const size = raw(quote.positionSizeUsd);
  const collateral = raw(quote.positionCollateralUsd);
  const fee = raw(quote.openFeeUsd);
  const leverage = fixed(quote.leverage);
  if (leverage <= SCALE || leverage > BigInt(intent.maxLeverage)*SCALE) {
    throw new Error("Jupiter's quoted position exceeds this desk's leverage limits.");
  }
  if (!entry || !liq || (intent.side === "long" ? liq >= entry : liq <= entry)) {
    throw new Error("Jupiter did not return a liquidation price on the correct side of entry.");
  }
  if (!collateral || !size || fee >= BigInt(input.inputTokenAmount)) {
    throw new Error("Jupiter returned inconsistent notional, collateral or open fees.");
  }
  const distance = (entry > liq ? entry-liq : liq-entry)*1_000_000n;
  // Nonnegative decimal ROUND_HALF_UP; exact at ties.
  const distanceTenThousandths = (distance*2n + entry)/(entry*2n);
  const decimalToNumber = (x: bigint, scale: bigint, precision: number) =>
    Number(`${x/scale}.${String(x%scale).padStart(precision, "0")}`);
  const usd = (x: bigint) => decimalToNumber(x, MICRO, 6);
  return { entry: usd(entry), liq: usd(liq), sizeUsd: usd(size), collateralUsd: usd(collateral), feeUsd: usd(fee),
    leverage: decimalToNumber(leverage, SCALE, 12), side: intent.side,
    liquidationDistancePct: decimalToNumber(distanceTenThousandths, 10_000n, 4),
    reviewWindowMs: 30_000 };
}
