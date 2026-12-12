/** A Solana slot is the window we aim under. The wallet signature is not in this number. */

import { ComputeBudgetProgram, type TransactionInstruction } from "@solana/web3.js";

export const AIM_MS = 200;
export const SLOT_MS = 215;

export type Lane = "desk" | "slot" | "road";

/** desk is under 200. slot is the ceiling. road means the read itself was late. */
export function laneOf(ms: number): Lane {
  if (!(ms >= 0)) return "road";
  if (ms < AIM_MS) return "desk";
  if (ms <= SLOT_MS) return "slot";
  return "road";
}

type Ready = { hash: string; lastValidBlockHeight: number; microLamports: number; ms: number; at: number };

let cached: Ready | null = null;
let fee = 5_000;
let feeAt = 0;
let warming: Promise<Ready> | null = null;

export async function slotHash(
  rpc: (method: string, params: unknown[]) => Promise<unknown>,
): Promise<{ hash: string; lastValidBlockHeight: number; microLamports: number; ms: number }> {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  if (cached && now - cached.at < 1_500) return { hash: cached.hash, lastValidBlockHeight: cached.lastValidBlockHeight, microLamports: cached.microLamports, ms: 0 };
  if (!warming) warming = pull(rpc, now).finally(() => { warming = null; });
  const got = await warming;
  return { hash: got.hash, lastValidBlockHeight: got.lastValidBlockHeight, microLamports: got.microLamports, ms: got.ms };
}

async function pull(
  rpc: (method: string, params: unknown[]) => Promise<unknown>,
  started: number,
): Promise<Ready> {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const fees = now - feeAt < 10_000 ? null : rpc("getRecentPrioritizationFees", []).catch(() => null);
  const [result, feeRows] = await Promise.all([
    rpc("getLatestBlockhash", [{ commitment: "processed" }]) as Promise<{ value?: { blockhash?: string; lastValidBlockHeight?: number } }>,
    fees,
  ]);
  const hash = result?.value?.blockhash;
  const last = result?.value?.lastValidBlockHeight;
  if (!hash || !Number.isSafeInteger(last)) throw new Error("No blockhash.");
  if (Array.isArray(feeRows)) {
    const nums = feeRows.map((row) => Number((row as { prioritizationFee?: number }).prioritizationFee) || 0).filter((n) => n > 0).sort((a, b) => a - b);
    if (nums.length) fee = Math.min(50_000, Math.max(1_000, nums[Math.floor(nums.length / 2)] ?? 5_000));
    feeAt = typeof performance !== "undefined" ? performance.now() : Date.now();
  }
  const ms = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
  cached = { hash, lastValidBlockHeight: last as number, microLamports: fee, ms, at: typeof performance !== "undefined" ? performance.now() : Date.now() };
  return cached;
}

export function priorityIx(microLamports: number): TransactionInstruction {
  return ComputeBudgetProgram.setComputeUnitPrice({ microLamports });
}
