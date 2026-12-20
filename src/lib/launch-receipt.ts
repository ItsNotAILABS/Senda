import { sha256 } from "@noble/hashes/sha2.js";

/** SHA-256 over the launch the wallet just signed. Recompute it from the same fields. */
export function launchReceipt(row: { mint: string; symbol: string; kind: string; lockSeconds: number; at: number }): string {
  const body = `${row.mint}|${row.symbol}|${row.kind}|${row.lockSeconds}|${row.at}`;
  const digest = sha256(new TextEncoder().encode(body));
  let hex = "";
  for (const byte of digest) hex += byte.toString(16).padStart(2, "0");
  return hex;
}
