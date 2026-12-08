/** A Solana slot is the window. A send uses a processed blockhash, and asks again if the read itself was slower than one slot. */

import { ComputeBudgetProgram, type TransactionInstruction } from "@solana/web3.js";

export const SLOT_MS = 215;

export async function slotHash(
  rpc: (method: string, params: unknown[]) => Promise<unknown>,
): Promise<{ hash: string; lastValidBlockHeight: number; microLamports: number; ms: number }> {
  const pull = async () => {
    const started = performance.now();
    const result = (await rpc("getLatestBlockhash", [{ commitment: "processed" }])) as {
      value?: { blockhash?: string; lastValidBlockHeight?: number };
    };
    const hash = result?.value?.blockhash;
    const last = result?.value?.lastValidBlockHeight;
    if (!hash || !Number.isSafeInteger(last)) throw new Error("No blockhash.");
    return { hash, lastValidBlockHeight: last as number, ms: performance.now() - started };
  };
  let got = await pull();
  if (got.ms > SLOT_MS) got = await pull();
  let microLamports = 5_000;
  try {
    const fees = (await rpc("getRecentPrioritizationFees", [])) as { prioritizationFee?: number }[];
    const nums = (Array.isArray(fees) ? fees : [])
      .map((row) => Number(row.prioritizationFee) || 0)
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    if (nums.length) microLamports = Math.min(50_000, Math.max(1_000, nums[Math.floor(nums.length / 2)] ?? 5_000));
  } catch {
    /* The floor still prices the send into the fee market. */
  }
  return { hash: got.hash, lastValidBlockHeight: got.lastValidBlockHeight, microLamports, ms: Math.round(got.ms) };
}

export function priorityIx(microLamports: number): TransactionInstruction {
  return ComputeBudgetProgram.setComputeUnitPrice({ microLamports });
}
