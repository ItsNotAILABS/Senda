/** What a bearer is allowed to put on chain: a token transfer, never a note. */

import { PublicKey, TransactionInstruction } from "@solana/web3.js";

export const TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
export const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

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
