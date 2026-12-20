/** The most one send may move, until the person raises it on Wallet. */

import { CAP_DEFAULT, CAP_FLOOR, CAP_MAX, SIGN_MIN_USD } from "./desk-protocol.ts";

const KEY = "senda.spendcap";

export type SpendAsk = {
  kind: "usdc" | "sol" | "spl" | "trade";
  symbol: string;
  amount: number;
  usd: number;
  cap: number;
};

export type SpendVerdict = { ok: true; usd: number; cap: number; line: string } | { ok: false; line: string };

export function spendCap(): number {
  if (typeof window === "undefined") return CAP_DEFAULT;
  const n = Number(window.localStorage.getItem(KEY));
  if (!Number.isFinite(n) || n < CAP_FLOOR) return CAP_DEFAULT;
  return Math.min(CAP_MAX, Math.round(n));
}

export function setSpendCap(n: number): number {
  const v = Math.min(CAP_MAX, Math.max(CAP_FLOOR, Math.round(n)));
  try {
    window.localStorage.setItem(KEY, String(v));
    window.dispatchEvent(new Event("senda-cap"));
  } catch {
    /* quota */
  }
  return v;
}

/** One decision for a send or a trade. Queue and sign both call this. An unpriced coin does not skip it. */
export function gateSpend(ask: SpendAsk): SpendVerdict {
  const cap = Math.min(CAP_MAX, Math.max(CAP_FLOOR, Math.round(Number(ask.cap)) || CAP_DEFAULT));
  const symbol = ask.symbol.trim() || "that";
  if (!Number.isFinite(ask.amount) || !(ask.amount > 0)) return { ok: false, line: "No amount. Nothing moves." };
  if (ask.kind === "usdc" || ask.kind === "trade") {
    const usd = Math.round(ask.amount * 100) / 100;
    if (usd < SIGN_MIN_USD) return { ok: false, line: "The smallest sign is $1." };
    if (usd > cap) return { ok: false, line: `$${usd} is over the $${cap} cap. Nothing moves.` };
    return { ok: true, usd, cap, line: `$${usd} ${symbol} is inside the $${cap} cap.` };
  }
  if (!Number.isFinite(ask.usd) || !(ask.usd > 0)) return { ok: false, line: `${symbol} has no dollar mark. The cap cannot pass it.` };
  const usd = Math.round(ask.usd * 100) / 100;
  if (usd > cap) return { ok: false, line: `${ask.amount} ${symbol} is about $${usd}, over the $${cap} cap. Nothing moves.` };
  return { ok: true, usd, cap, line: `${ask.amount} ${symbol} is about $${usd}, inside the $${cap} cap.` };
}
