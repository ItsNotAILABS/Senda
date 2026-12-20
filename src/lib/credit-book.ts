/** Credit is an account on a wallet. The phone tab is only a cache. */

import { PublicKey } from "@solana/web3.js";

export const FOUNDERS = new Set<string>([]);

export type CreditKind = "founder" | "metered";

export type CreditAccount = {
  wallet: string;
  kind: CreditKind;
  boughtCents: number;
  spentCents: number;
};

const BOUND = "senda.credit.wallet";
const SECRET = "senda.credit.secret";

export function creditMessage(wallet: string): string {
  return `SENDA CREDIT v1\n${wallet}`;
}

export function creditKind(wallet: string): CreditKind {
  return FOUNDERS.has(wallet) ? "founder" : "metered";
}

export function creditLeft(row: CreditAccount): number | null {
  if (row.kind === "founder") return null;
  return Math.max(0, row.boughtCents - row.spentCents) / 100;
}

export function boundWallet(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = window.localStorage.getItem(BOUND) || "";
    return new PublicKey(raw).toBase58();
  } catch {
    return "";
  }
}

export function rememberWallet(wallet: string) {
  try {
    window.localStorage.setItem(BOUND, new PublicKey(wallet).toBase58());
  } catch {
    /* private mode */
  }
}

export function creditSecret(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(SECRET) || "";
}

export function rememberSecret(secret: string) {
  if (!secret) return;
  try {
    window.localStorage.setItem(SECRET, secret);
  } catch {
    /* private mode */
  }
}
