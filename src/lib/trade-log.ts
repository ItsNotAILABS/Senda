/** Signed swaps this browser has sent. The signature is public. The list is not sealed. */

import { invalidateChain, showInPhantom } from "@/lib/phantom";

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

/** One signed fill. The blotter, the balances, and Phantom's list all hear it. */
export function fileFill(row: Omit<TradeFill, "at"> & { owner?: string }) {
  rememberTrade(row);
  if (row.owner) invalidateChain(row.owner);
  if (row.side === "buy" && row.mint && !SKIP_WATCH.has(row.mint)) void showInPhantom(row.mint);
  if (row.owner) watchSpend(row.signature, row.owner, row);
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
