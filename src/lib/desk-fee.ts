/** One fee, on entry. A market buy is 0.10%. A resting buy is 0.05% when the fill can pay USDC. Selling to USDC and closing are free. */

import { PublicKey } from "@solana/web3.js";
import { SENDA_USDC } from "@/lib/senda-receive";
import { chosenAccount } from "@/lib/wallets";

/** Resting buy, charged on the fill when Jupiter can take it in USDC. */
export const ORDER_FEE_BPS = 5;
export const DEEP_FEE_BPS = ORDER_FEE_BPS;
/** Market buy or opening a position. */
export const MARKET_FEE_BPS = 10;
/** A trade the agent created. A trade a person places is not this rate. */
export const AGENT_FEE_BPS = 2;
/** Older wider book. Still recognized so a leftover caller does not drop its fee. */
export const DESK_FEE_BPS = 8;
export const SEND_FEE_BPS = 10;

const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type TradeLane = "hand" | "agent" | "batch" | "order" | "convert";
export type FeeSide = "buy" | "sell";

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
  return (usd * chargedBps(ORDER_FEE_BPS)) / 10_000;
}

export function deskFeeLine(usd: number): string {
  const entry = tradeSpread(usd, "hand", "buy");
  const rest = tradeSpread(usd, "order", "buy");
  const entryShown = entry.usd > 0 ? `$${entry.usd.toFixed(4)}` : "$0";
  const restShown = rest.usd > 0 ? `$${rest.usd.toFixed(4)}` : "$0";
  return `A market buy is 0.10%, ${entryShown} on this size. A limit, stop, TWAP, or DCA is 0.05%, ${restShown}, taken in USDC before it rests. A market sell to USDC is free. Leaving Solana is 0.05% on Standard, 0.15% on Faster, and 0.40% on Fastest. A USDC send is 0.10%. A trade the agent creates is 0.02%.`;
}

export function feeQuoteParam(bps = 0): string {
  if (!deskFeeAccount() || !(bps > 0) || bps > 40) return "";
  return `&platformFeeBps=${bps}`;
}

export function feeSwapBody(bps = 0): { feeAccount?: string; platformFeeBps?: number } {
  const account = deskFeeAccount();
  if (!account || !(bps > 0) || bps > 40) return {};
  return { feeAccount: account, platformFeeBps: bps };
}

/** Trigger takes a USDC output fee on the fill. A token buy is charged in USDC up front, from this same rate, because the output is not USDC. */
export function orderFeeAttach(outputMint: string): { feeAccount?: string; feeBps?: string } {
  if (outputMint !== USDC_MINT.toBase58()) return {};
  return { feeAccount: usdcFeeAccount(), feeBps: String(chargedBps(ORDER_FEE_BPS)) };
}

/** Leaving Solana. Standard, Faster, and Fastest are different cuts. They are not one number. */
export const RAIL_BPS = { standard: 5, faster: 15, fastest: 40 } as const;

export type RailSpeed = keyof typeof RAIL_BPS;

export function railBps(speed: RailSpeed): number {
  return chargedBps(RAIL_BPS[speed]);
}

export function cutUsd(usd: number, bps: number): number {
  if (!(usd > 0) || !(bps > 0)) return 0;
  return Math.round(usd * bps) / 10_000;
}

export type FeeTake = { at: number; lane: string; bps: number; usd: number; signature: string };

const FEE_KEY = "senda.fee.takes.v1";

export function recordTake(row: FeeTake): void {
  if (typeof window === "undefined") return;
  try {
    const prev = listTakes();
    const next = [row, ...prev.filter((item) => item.signature !== row.signature)].slice(0, 200);
    localStorage.setItem(FEE_KEY, JSON.stringify(next));
  } catch {
    /* the signature still happened */
  }
}

export function listTakes(): FeeTake[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(FEE_KEY) || "[]") as FeeTake[];
    return Array.isArray(raw) ? raw.filter((row) => row && typeof row.signature === "string" && row.usd > 0) : [];
  } catch {
    return [];
  }
}

/** Picking the better route is not a fee. The entry fee is charged on a buy, separately. */
export function takeBps(impact: number, savedBps: number): number {
  if (!(savedBps > 0) || impact > 1) return 0;
  return 0;
}

/** 0.10% on a USDC desk send, free under $5, no ceiling. The payee receives the full amount. */
export function sendCut(usd: number): { bps: number; usd: number; why: string } {
  if (!(usd >= 5)) return { bps: 0, usd: 0, why: "Under $5 a USDC send is free." };
  const bps = chargedBps(SEND_FEE_BPS);
  const raw = (usd * bps) / 10_000;
  const fee = Math.round(raw * 10_000) / 10_000;
  const shown = Math.round(fee * 100) / 100;
  const usdFee = shown >= 0.01 ? shown : fee;
  const rate = bps < SEND_FEE_BPS ? `${(bps / 100).toFixed(2)}% while recovery is on` : "0.10%";
  return { bps, usd: usdFee, why: `They receive the full amount. You pay $${usdFee.toFixed(2)} on top. ${rate}, and it does not stop at $0.50.` };
}

/** Buy or open: 0.10% market, 0.05% resting. Sell or close: free. A convert lane stays free for a caller that still names it. */
export function tradeSpread(usd: number, lane: TradeLane = "hand", side: FeeSide = "buy", owner = ""): { bps: number; usd: number; why: string } {
  if (!(usd > 0)) return { bps: 0, usd: 0, why: "No size. No fee." };
  if (lane === "convert" || side === "sell") {
    return { bps: 0, usd: 0, why: "Selling to USDC and closing are free." };
  }
  const agent = lane === "agent" || lane === "batch";
  const resting = lane === "order";
  const base = agent ? AGENT_FEE_BPS : resting ? ORDER_FEE_BPS : MARKET_FEE_BPS;
  const bps = chargedBps(base, owner);
  const cut = Math.round(((usd * bps) / 10_000) * 10_000) / 10_000;
  const who = lane === "batch" ? "Agent batch" : lane === "agent" ? "Agent" : resting ? "Resting buy" : "Entry";
  const rate = `${(bps / 100).toFixed(2)}%`;
  const cutLine = bps < base ? ` Recovery is on, so this is ${base - bps} bps under the desk rate.` : "";
  const scope = agent ? " This trade was created by the agent. A trade you place is still 0.10% on a market buy and 0.05% when it rests." : "";
  return {
    bps,
    usd: cut,
    why: `${who}. ${rate}, $${cut.toFixed(4)}. One fee, on the way in. A sell to USDC is free.${cutLine}${scope}`,
  };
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
  return { bps: 0, savedBps, why: `Route saved ${savedBps.toFixed(1)} bps. Picking it is free. A market buy is still 0.10%. A sell to USDC is free.` };
}

/** Recovery keeps 35% of the desk rate. 10 bps becomes 3. That is 70% off, which is past 60%. */
const REC_KEEP = 0.35;
const REC_TRADES = 10;
const REC_LOW = 0.05;
const REC_KEY = "senda.recovery.v1";

type Rec = { on: boolean; left: number; lock: number; peak: number; seen: string[] };

function emptyRec(): Rec {
  return { on: false, left: 0, lock: 0, peak: 0, seen: [] };
}

function recBag(): Record<string, Rec> {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(REC_KEY) || "{}") as Record<string, Rec>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writeRec(bag: Record<string, Rec>) {
  try {
    localStorage.setItem(REC_KEY, JSON.stringify(bag));
  } catch {
    /* the fee still has the published rate */
  }
}

function nextMonday(now = Date.now()): number {
  const d = new Date(now);
  const day = d.getUTCDay();
  const add = day === 0 ? 1 : 8 - day;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + add);
}

export function chargedBps(bps: number, owner = ""): number {
  if (!(bps > 0)) return 0;
  const who = owner || chosenAccount();
  if (who.length < 32) return bps;
  const row = recBag()[who];
  if (!row?.on || !(row.left > 0)) return bps;
  return Math.max(1, Math.floor(bps * REC_KEEP));
}

export function notePeak(owner: string, equity: number) {
  if (owner.length < 32 || !(equity > 0) || typeof window === "undefined") return;
  const bag = recBag();
  const row = bag[owner] || emptyRec();
  if (equity > row.peak) {
    row.peak = equity;
    bag[owner] = row;
    writeRec(bag);
  }
}

export function recoveryOf(owner: string, equity = 0): { on: boolean; left: number; eligible: boolean; lock: number; peak: number } {
  const row = owner.length >= 32 ? recBag()[owner] || emptyRec() : emptyRec();
  const mark = Math.max(row.peak, equity);
  const eligible = mark > 0 && equity > 0 && equity / mark <= REC_LOW && Date.now() >= row.lock && !row.on;
  return { on: row.on && row.left > 0, left: row.left, eligible, lock: row.lock, peak: row.peak };
}

export function armRecovery(owner: string, equity: number): { ok: boolean; error?: string } {
  if (owner.length < 32) return { ok: false, error: "Connect the wallet this account signs with." };
  const bag = recBag();
  const row = bag[owner] || emptyRec();
  if (equity > row.peak) row.peak = equity;
  if (row.on && row.left > 0) return { ok: true };
  if (Date.now() < row.lock) return { ok: false, error: "Recovery was used this week. It opens again Monday." };
  if (!(row.peak > 0) || !(equity > 0) || equity / row.peak > REC_LOW) {
    return { ok: false, error: "Recovery opens when this account is at 5% of its high." };
  }
  row.on = true;
  row.left = REC_TRADES;
  bag[owner] = row;
  writeRec(bag);
  return { ok: true };
}

export function stopRecovery(owner: string) {
  if (owner.length < 32) return;
  const bag = recBag();
  const row = bag[owner] || emptyRec();
  row.on = false;
  row.left = 0;
  row.lock = nextMonday();
  bag[owner] = row;
  writeRec(bag);
}

/** An open or a close. The same signature does not count twice. Ten of them end the week. */
export function countRecovery(owner: string, signature: string) {
  if (owner.length < 32 || signature.length < 8) return;
  const bag = recBag();
  const row = bag[owner];
  if (!row?.on || !(row.left > 0)) return;
  if (row.seen.includes(signature)) return;
  row.seen = [signature, ...row.seen].slice(0, 24);
  row.left -= 1;
  if (row.left <= 0) {
    row.on = false;
    row.left = 0;
    row.lock = nextMonday();
  }
  bag[owner] = row;
  writeRec(bag);
}
