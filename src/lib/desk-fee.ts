/** Existing lanes. A market fill is 0.10%. A maker order is 0.05%. A send is 0.10%. A convert is free. */

import { PublicKey } from "@solana/web3.js";
import { SENDA_USDC } from "@/lib/senda-receive";

/** Limit, stop, TWAP. Maker. */
export const ORDER_FEE_BPS = 5;
export const DEEP_FEE_BPS = ORDER_FEE_BPS;
/** Market fill. Hand, agent, or batch. */
export const MARKET_FEE_BPS = 10;
/** Older wider book. Still recognized so a leftover caller does not drop its fee. */
export const DESK_FEE_BPS = 8;
export const SEND_FEE_BPS = 10;

const CHARGED = new Set([ORDER_FEE_BPS, MARKET_FEE_BPS, DESK_FEE_BPS]);

const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type TradeLane = "hand" | "agent" | "batch" | "order" | "convert";

function envKey(name: string): string {
  const fromProcess = typeof process !== "undefined" ? process.env[name] || "" : "";
  const fromVite = (import.meta.env?.[name] as string | undefined) || "";
  const raw = (fromProcess || fromVite).trim();
  return KEY.test(raw) ? raw : "";
}

function envFirst(...names: string[]): string {
  for (const name of names) {
    const hit = envKey(name);
    if (hit) return hit;
  }
  return "";
}

/** SOL wallet that owns the fee. A USDC transfer must not target this address. */
export function feeWallet(): string {
  return envFirst("SENDA_FEE_WALLET", "VITE_SENDA_FEE_WALLET", "SENDA_FEE_ACCOUNT", "VITE_SENDA_FEE_ACCOUNT") || SENDA_USDC;
}

function derivedAta(owner: string): string {
  return PublicKey.findProgramAddressSync(
    [new PublicKey(owner).toBuffer(), TOKEN_PROGRAM.toBuffer(), USDC_MINT.toBuffer()],
    ATA_PROGRAM,
  )[0].toBase58();
}

/** The USDC token account that actually receives a fee. Jupiter cannot pay a wallet address. */
export function sendaFeeAta(): string {
  return envFirst("SENDA_FEE_USDC_ATA", "VITE_SENDA_FEE_USDC_ATA") || derivedAta(feeWallet());
}

/** USDC desk sends. Always the token account, never the SOL wallet. */
export function usdcFeeAccount(): string {
  return sendaFeeAta();
}

/** Jupiter's feeAccount is the same USDC token account. */
export function deskFeeAccount(): string {
  return sendaFeeAta();
}

/** A skipped fee is logged. It must not fail the send, and it must not disappear quietly. */
export function noteSkippedFee(why: string) {
  const line = `senda.fee.skip ${why}`;
  console.warn(line);
}

/** True when account data is a classic USDC token account. A system-owned wallet is false. */
export function isUsdcMintAccount(ownerProgram: string, dataBase64: string): boolean {
  if (ownerProgram !== TOKEN_PROGRAM.toBase58() || !dataBase64) return false;
  try {
    const bin = atob(dataBase64);
    if (bin.length < 32) return false;
    const mint = new Uint8Array(32);
    for (let i = 0; i < 32; i += 1) mint[i] = bin.charCodeAt(i);
    return new PublicKey(mint).equals(USDC_MINT);
  } catch {
    return false;
  }
}

export function deskFeeUsd(usd: number): number {
  if (!(usd > 0)) return 0;
  return (usd * ORDER_FEE_BPS) / 10_000;
}

export function deskFeeLine(usd: number): string {
  const cut = deskFeeUsd(usd);
  const shown = cut > 0 ? `$${cut.toFixed(4)}` : "$0";
  return `A limit, a stop, or a TWAP is ${ORDER_FEE_BPS} bps, 0.05%. ${shown} on this size. A market fill is ${MARKET_FEE_BPS} bps. A send is ${SEND_FEE_BPS} bps. A convert, including the automatic SOL top-up, is free. A limit that pays USDC asks Jupiter to take the 0.05% when it fills. If Jupiter refuses that fee account, the order still signs and the skip is logged.`;
}

export function feeQuoteParam(bps = 0): string {
  if (!deskFeeAccount() || !CHARGED.has(bps)) return "";
  return `&platformFeeBps=${bps}`;
}

export function feeSwapBody(bps = 0): { feeAccount?: string; platformFeeBps?: number } {
  const account = deskFeeAccount();
  if (!account || !CHARGED.has(bps)) return {};
  return { feeAccount: account, platformFeeBps: bps };
}

/** Jupiter Trigger accepts feeBps only with a fee account of the output mint. This desk has a USDC account, so only a USDC payout can carry the maker fee. */
export function orderFeeAttach(outputMint: string): { feeAccount?: string; feeBps?: string } {
  if (outputMint !== USDC_MINT.toBase58()) return {};
  const account = sendaFeeAta();
  if (!account) return {};
  return { feeAccount: account, feeBps: String(ORDER_FEE_BPS) };
}

/** Picking the better route is not a fee. The market fee is charged on the fill, separately. */
export function takeBps(impact: number, savedBps: number): number {
  if (!(savedBps > 0) || impact > 1) return 0;
  return 0;
}

/** 0.10% on a USDC desk send, free under $5, no ceiling. The payee receives the full amount. */
export function sendCut(usd: number): { bps: number; usd: number; why: string } {
  if (!(usd >= 5)) return { bps: 0, usd: 0, why: "Under $5 a USDC send is free." };
  const raw = (usd * SEND_FEE_BPS) / 10_000;
  const fee = Math.round(raw * 10_000) / 10_000;
  const shown = Math.round(fee * 100) / 100;
  const usdFee = shown >= 0.01 ? shown : fee;
  return { bps: SEND_FEE_BPS, usd: usdFee, why: `They receive the full amount. You pay $${usdFee.toFixed(2)} on top. 0.10%, and it does not stop at $0.50.` };
}

/** Market is 0.10%. A maker order is 0.05%. A convert is 0. Any size. No second credit. */
export function tradeSpread(usd: number, lane: TradeLane = "hand"): { bps: number; usd: number; why: string } {
  if (!(usd > 0)) return { bps: 0, usd: 0, why: "No size. No spread." };
  if (lane === "convert") return { bps: 0, usd: 0, why: "A convert is free. So is the automatic convert that tops up SOL for a network fee. Jupiter, Ultra, Raydium, and DFlow are still asked." };
  const maker = lane === "order";
  const bps = maker ? ORDER_FEE_BPS : MARKET_FEE_BPS;
  const cut = Math.round(((usd * bps) / 10_000) * 10_000) / 10_000;
  const kind = lane === "batch" ? "Agent batch" : lane === "agent" ? "Agent market" : maker ? "Maker order" : "Market";
  const rate = maker ? "0.05%" : "0.10%";
  return { bps, usd: cut, why: `${kind}. ${rate}, $${cut.toFixed(4)}. A market is 0.10%. A limit, a stop, and a TWAP are 0.05%. A send is 0.10%. A convert is free. No second credit.` };
}

/** The race is free. It reports how many bps the better quote saved. It does not add a fee. */
export function routeEarn(best: number, plain: number, impact: number): { bps: number; savedBps: number; why: string } {
  if (!(best > 0) || !(plain > 0) || best === plain) {
    return { bps: 0, savedBps: 0, why: "One quote. Nothing was beaten. Comparing routes is free." };
  }
  const top = Math.max(best, plain);
  const base = Math.min(best, plain);
  const savedBps = ((top - base) / base) * 10_000;
  if (impact > 1) return { bps: 0, savedBps, why: `Impact is ${impact.toFixed(2)}%. Thin book. The comparison is still free.` };
  return { bps: 0, savedBps, why: `Route saved ${savedBps.toFixed(1)} bps. Picking it is free. A market fill is still 0.10%. A convert is still free.` };
}
