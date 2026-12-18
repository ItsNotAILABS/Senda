import { rankBook } from "@/lib/book-strategies";

export type Print = { symbol: string; mint: string; last: number; premium: number | null; liquidity: number };

export type TradePlan = {
  ok: true;
  kind: "trade";
  symbol: string;
  mint: string;
  side: "buy" | "sell";
  usd: number;
  why: string;
};

export type HostedService = {
  id: string;
  agent: string;
  name: string;
  strategy: "discount" | "premium";
  priceUsd: number;
  repo: string;
  memo: string;
  at: string;
};

const KEY = "senda.services.v1";

/** A strategy picks one size. It does not sign. The rank is the same one the book uses. */
export function planTrade(book: Print[], strategy: "discount" | "premium", maxUsd: number, cap: number): TradePlan | { ok: false; line: string } {
  const ranked = rankBook(
    book.map((row) => ({ symbol: row.symbol, mint: row.mint, last: row.last, premium: row.premium, liquidity: row.liquidity, change24h: null })),
    Math.min(maxUsd, cap),
  );
  const pick = ranked.find((row) => (strategy === "discount" ? row.side === "buy" : row.side === "sell"));
  if (!pick) {
    return { ok: false, line: strategy === "discount" ? "Nothing is 2% under its mark in a pool that can take the clip." : "Nothing is 2% over its mark in a pool that can take the clip." };
  }
  const usd = Math.min(pick.usd, maxUsd, cap);
  if (!(usd >= 1)) return { ok: false, line: `${pick.symbol} is too thin for $1.` };
  return { ok: true, kind: "trade", symbol: pick.symbol, mint: pick.mint, side: pick.side, usd, why: pick.line };
}

export function serviceMemo(name: string, strategy: "discount" | "premium", repo: string): string {
  const clean = name.replace(/[^A-Za-z0-9 ]/g, "").trim().slice(0, 24) || "service";
  const git = repo.replace(/\s/g, "").slice(0, 48);
  return `SENDA-SERVICE 1 ${clean} ${strategy} ${git || "-"}`.slice(0, 80);
}

export function listServices(): HostedService[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY) || "[]") as HostedService[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function hostService(input: { agent: string; name: string; strategy: "discount" | "premium"; priceUsd: number; repo: string }): HostedService {
  const row: HostedService = {
    id: crypto.randomUUID(),
    agent: input.agent.slice(0, 48) || "Agent",
    name: input.name.trim().slice(0, 48) || "Service",
    strategy: input.strategy,
    priceUsd: Math.min(5000, Math.max(1, Math.round(input.priceUsd) || 1)),
    repo: input.repo.trim().slice(0, 120),
    memo: serviceMemo(input.name, input.strategy, input.repo),
    at: new Date().toISOString(),
  };
  const next = [row, ...listServices()].slice(0, 20);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  return row;
}
