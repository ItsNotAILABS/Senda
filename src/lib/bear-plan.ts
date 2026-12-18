/** What a bearer is allowed to put on chain: a token transfer, never a note. */

import { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { SENDA_USDC } from "./senda-receive.ts";

export const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
export const FEE_BPS = 10n;
/** Account 2 cash. The 0.10% bearer fee lands here, and only after its token account exists. */
export const FEE_OWNER = SENDA_USDC;

export function transferData(amount: bigint): Uint8Array {
  const data = new Uint8Array(9);
  data[0] = 3;
  new DataView(data.buffer).setBigUint64(1, amount, true);
  return data;
}

export function usdcTransferIx(source: PublicKey, dest: PublicKey, owner: PublicKey, raw: bigint): TransactionInstruction {
  if (raw <= 0n) throw new Error("Enter an amount.");
  return new TransactionInstruction({
    programId: TOKEN_PROGRAM,
    keys: [
      { pubkey: source, isSigner: false, isWritable: true },
      { pubkey: dest, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: false },
    ],
    data: transferData(raw),
  });
}

export function assertUnlabeled(ixs: TransactionInstruction[]): void {
  for (const ix of ixs) {
    if (ix.programId.equals(MEMO_PROGRAM)) throw new Error("A bearer send does not carry a note.");
  }
}

export function readTransferAmount(data: Uint8Array): bigint {
  if (data[0] !== 3 || data.byteLength < 9) throw new Error("Not a token transfer.");
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(1, true);
}

/** 10 bps, integer. 9_999 atoms is a fee of 9, not zero. Under 1_000 atoms the fee floors to 0. */
export function splitFund(raw: bigint): { ticket: bigint; fee: bigint } {
  if (raw <= 0n) throw new Error("Enter an amount.");
  const fee = (raw * FEE_BPS) / 10_000n;
  return { ticket: raw - fee, fee };
}

/** Create an account before anything transfers into it. A missing fee account is not a transfer target. */
export function fundSteps(destExists: boolean, fee: bigint, feeExists: boolean): string[] {
  const steps: string[] = [];
  if (!destExists) steps.push("create-dest");
  if (fee > 0n && !feeExists) steps.push("create-fee");
  steps.push("transfer-ticket");
  if (fee > 0n) steps.push("transfer-fee");
  const feeAt = steps.indexOf("transfer-fee");
  const openAt = steps.indexOf("create-fee");
  if (feeAt !== -1 && openAt !== -1 && openAt > feeAt) throw new Error("The fee account is used before it exists.");
  return steps;
}

export type Witness = "final" | "failed" | "confirming";

type Bal = { owner?: string; uiTokenAmount?: { amount?: string } };

export function witnessOf(row: { err?: unknown; confirmationStatus?: string } | null | undefined, answered: boolean): Witness {
  if (!answered || !row) return "confirming";
  if (row.err) return "failed";
  if (row.confirmationStatus === "confirmed" || row.confirmationStatus === "finalized") return "final";
  return "confirming";
}

/** The receiver is whoever gained tokens after the bearer went to zero. A fund, or a fee-only gain, is not a claim. */
export function claimDest(tx: unknown, bearer: string): string {
  const meta = (tx as { meta?: { preTokenBalances?: Bal[]; postTokenBalances?: Bal[] } } | null)?.meta;
  const pre = new Map<string, bigint>();
  const post = new Map<string, bigint>();
  for (const row of meta?.preTokenBalances ?? []) {
    if (!row.owner) continue;
    pre.set(row.owner, (pre.get(row.owner) ?? 0n) + BigInt(row.uiTokenAmount?.amount || "0"));
  }
  for (const row of meta?.postTokenBalances ?? []) {
    if (!row.owner) continue;
    post.set(row.owner, (post.get(row.owner) ?? 0n) + BigInt(row.uiTokenAmount?.amount || "0"));
  }
  const before = pre.get(bearer) ?? 0n;
  const after = post.get(bearer) ?? 0n;
  if (before === 0n || after !== 0n) return "";
  let best = "";
  let gain = 0n;
  for (const owner of new Set([...pre.keys(), ...post.keys()])) {
    if (owner === bearer) continue;
    const up = (post.get(owner) ?? 0n) - (pre.get(owner) ?? 0n);
    if (up > gain) {
      gain = up;
      best = owner;
    }
  }
  return best;
}
