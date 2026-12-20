/** The capsule is the Solana identity of a mint. It is not a second token. */

import { readRoutes, type RouteBin } from "./mesie-route.ts";

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
/** Atomic settle. Two USDC legs, one instruction. Only a work capsule carries it. */
export const SETTLE_PROGRAM = "FAL9BxENMTA4zubme3jRqFWbAUuJyhmFnxSzSx3qiiKE";

export type Capsule = {
  mint: string;
  chain: "solana";
  tokenProgram: string | null;
  tokenProgramName: "Token" | "Token-2022" | null;
  solscan: string;
  quoteMs: number | null;
  settle: string | null;
};

export function sealCapsule(input: {
  mint: string;
  token2022?: boolean | null;
  quoteMs?: number | null;
  work?: boolean;
}): Capsule | null {
  const mint = input.mint.trim();
  if (!B58.test(mint)) return null;
  const known = input.token2022 === true || input.token2022 === false;
  const ms = input.quoteMs;
  return {
    mint,
    chain: "solana",
    tokenProgram: !known ? null : input.token2022 ? TOKEN_2022 : TOKEN_PROGRAM,
    tokenProgramName: !known ? null : input.token2022 ? "Token-2022" : "Token",
    solscan: `https://solscan.io/token/${mint}`,
    quoteMs: typeof ms === "number" && Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : null,
    settle: input.work ? SETTLE_PROGRAM : null,
  };
}

/** The route the desk keeps. Two quotes go through the coherence gate. One quote is that quote. */
export function keepRoute(rows: RouteBin[]): RouteBin | null {
  if (!rows.length) return null;
  const read = readRoutes(rows);
  let best: RouteBin | null = null;
  rows.forEach((row, i) => {
    if (!read.keep[i]) return;
    if (!best || row.ms < best.ms) best = row;
  });
  return best;
}
