/** A strategy picks one size. It does not sign. */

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

export function planTrade(book: Print[], strategy: "discount" | "premium", maxUsd: number, cap: number): TradePlan | { ok: false; line: string } {
  const live = book.filter((row) => row.mint.length >= 32 && row.last > 0 && row.premium != null);
  const pool = strategy === "discount" ? live.filter((row) => (row.premium ?? 0) <= -0.02) : live.filter((row) => (row.premium ?? 0) >= 0.02);
  const ranked = [...pool].sort((a, b) => (strategy === "discount" ? (a.premium ?? 0) - (b.premium ?? 0) : (b.premium ?? 0) - (a.premium ?? 0)));
  const pick = ranked[0];
  if (!pick || pick.premium == null) return { ok: false, line: strategy === "discount" ? "Nothing is 2% under its mark." : "Nothing is 2% over its mark." };
  const room = pick.liquidity > 0 ? Math.floor(pick.liquidity * 0.02 * 100) / 100 : maxUsd;
  const usd = Math.min(maxUsd, cap, room);
  if (!(usd >= 1)) return { ok: false, line: `${pick.symbol} is too thin for $1.` };
  const gap = `${pick.premium >= 0 ? "+" : ""}${(pick.premium * 100).toFixed(1)}%`;
  return {
    ok: true,
    kind: "trade",
    symbol: pick.symbol,
    mint: pick.mint,
    side: strategy === "discount" ? "buy" : "sell",
    usd,
    why: `${pick.symbol} is ${gap} versus the mark. Size $${usd}, inside the cap and inside 2% of the pool.`,
  };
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
