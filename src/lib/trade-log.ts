/** Signed swaps this browser has sent. The signature is public. The list is not sealed. */

import { confirmSig, invalidateChain, showInPhantom } from "@/lib/phantom";
import { countRecovery } from "@/lib/desk-fee";

const KEY = "senda.trades.v1";
const EVENT = "senda-trade";
let fillHeld: TradeFill | null = null;
let fillGate = false;

/** Keep the receipt off the screen until the swap landing has played. */
export function holdFill() {
  fillGate = true;
  fillHeld = null;
}

export function releaseFill() {
  fillGate = false;
  const row = fillHeld;
  fillHeld = null;
  if (row && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT, { detail: row }));
}
const SKIP_WATCH = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH",
  "So11111111111111111111111111111111111111112",
]);

export type TradeFill = {
  at: number;
  symbol: string;
  side: "buy" | "sell" | "send";
  usd: number;
  mint: string;
  signature: string;
  qty?: number;
  /** Dollars, SOL, or token units that left for the swap itself. */
  paidUi?: number;
  paidAsset?: string;
  /** What the output side was denominated in. USDC on a sell, the token on a buy. */
  receivedAsset?: string;
  /** Swap desk title, for example SOL → USDC. A buy or a sell leaves this empty. */
  title?: string;
  /** Fill price in dollars per token received. */
  executed?: number;
  /** Screen price the ticket showed before the route. */
  refPrice?: number;
  quotedUi?: number;
  slippageBps?: number;
  platformFeeBps?: number;
  impact?: number;
  route?: string;
  /** Who was paid, when this was a send. */
  to?: string;
  /** Signature + priority, in SOL. */
  solFee?: number;
  /** Rent for a token account created in this transaction. Once per mint. */
  solRent?: number;
  solTotal?: number;
  ataNew?: boolean;
};

export function listTrades(): TradeFill[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as TradeFill[];
    return Array.isArray(raw) ? raw.filter((r) => r && typeof r.signature === "string") : [];
  } catch {
    return [];
  }
}

export function rememberTrade(row: Omit<TradeFill, "at">) {
  const prior = listTrades().find((r) => r.signature === row.signature);
  const next: TradeFill = { ...(prior ?? { at: 0, symbol: "", side: "buy", usd: 0, mint: "", signature: row.signature }), at: prior?.at || Date.now() };
  for (const [key, value] of Object.entries(row)) {
    if (value === undefined || value === "") continue;
    (next as unknown as Record<string, unknown>)[key] = value;
  }
  if (prior?.symbol && prior.symbol !== "Token" && row.mint && row.symbol === row.mint.slice(0, 4)) next.symbol = prior.symbol;
  const rows = [next, ...listTrades().filter((r) => r.signature !== row.signature)].slice(0, 80);
  try {
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch {
    /* quota */
  }
  if (typeof window === "undefined") return;
  if (fillGate) {
    fillHeld = next;
    return;
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
}

/** Open the receipt for a signature this phone already has. The chain record does not change. */
export function showReceipt(row: TradeFill) {
  if (typeof window === "undefined" || !row.signature) return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: row }));
}

/** One signed fill. The blotter hears it now. The host book hears it after the chain has seen the signature. */
export function fileFill(row: Omit<TradeFill, "at"> & { owner?: string }) {
  const seen = listTrades().some((item) => item.signature === row.signature);
  rememberTrade(row);
  if (!seen && row.owner && (row.side === "buy" || row.side === "sell")) countRecovery(row.owner, row.signature);
  if (row.owner) invalidateChain(row.owner);
  if (row.side === "buy" && row.mint && !SKIP_WATCH.has(row.mint)) void showInPhantom(row.mint);
  if (row.owner) watchSpend(row.signature, row.owner, row);
  void settle(row);
}

const statusOf = new Map<string, { state: "landed" | "rejected" | "unconfirmed"; line?: string }>();

function tell(signature: string, state: "landed" | "rejected" | "unconfirmed", line?: string) {
  statusOf.set(signature, { state, line });
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("senda-trade-status", { detail: { signature, state, line } }));
}

export function tradeStatus(signature: string) {
  return statusOf.get(signature);
}

async function settle(row: Omit<TradeFill, "at"> & { owner?: string }) {
  let rejected = false;
  try {
    await confirmSig(row.signature);
  } catch (error) {
    const line = error instanceof Error ? error.message : "The chain has not confirmed it.";
    if (!line.startsWith("The chain rejected")) {
      tell(row.signature, "unconfirmed", line);
      return;
    }
    rejected = true;
  }
  const data = {
    signature: row.signature,
    at: Date.now(),
    side: row.side,
    symbol: row.symbol || "SOL",
    mint: row.mint || "",
    usd: Number(row.usd) || 0,
    paidUi: row.paidUi,
    paidAsset: row.paidAsset,
    title: row.title,
    route: row.route,
    owner: row.owner,
    to: row.to,
    qty: row.qty,
    px: row.executed,
  };
  let last = "The chain has not confirmed it. Do not send it again.";
  for (let i = 0; i < 4; i += 1) {
    try {
      const { fileChain } = await import("@/lib/chain-book-fns");
      const done = await fileChain({ data });
      if (!done.ok) {
        last = done.error;
      } else if (done.err || rejected) {
        tell(row.signature, "rejected", "The chain rejected the transaction.");
        return;
      } else {
        tell(row.signature, "landed");
        return;
      }
    } catch (error) {
      last = error instanceof Error ? error.message : last;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  tell(row.signature, rejected ? "rejected" : "unconfirmed", last);
}

function watchSpend(signature: string, owner: string, row: Omit<TradeFill, "at">) {
  void (async () => {
    const { readSolSpend } = await import("@/lib/fill-cost");
    for (let i = 0; i < 8; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, i === 0 ? 900 : 1600));
      const spend = await readSolSpend(signature, owner).catch(() => null);
      if (!spend) continue;
      rememberTrade({
        ...row,
        signature,
        solFee: spend.fee,
        solRent: spend.rent,
        solTotal: spend.total,
        ataNew: spend.ataNew,
      });
      return;
    }
  })();
}

/** Dollars this browser has signed. Another device, and another person, are not in this number. */
export function deskVolume(): { usd: number; n: number } {
  const rows = listTrades().filter((r) => r.side === "buy" || r.side === "sell");
  const usd = rows.reduce((sum, row) => sum + (Number(row.usd) || 0), 0);
  return { usd: Math.round(usd * 100) / 100, n: rows.length };
}

export function onTrades(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
