import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { loadCoins, type LiveCoin } from "@/lib/coin-tape";
import { tapeNow, watchTape } from "@/lib/live-tape";
import type { TapeRow } from "@/lib/world-book";
import { cn } from "@/lib/utils";

const URL = "https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=40";

let cache: LiveCoin[] = [];
const listeners = new Set<(rows: LiveCoin[]) => void>();
let timer = 0;

function sane(row: LiveCoin): boolean {
  return !!row.id && !!row.symbol && row.price > 0 && row.symbol.length >= 2 && row.symbol.length <= 12 && Number.isFinite(row.change);
}

function fromTape(rows: TapeRow[]): LiveCoin[] {
  return rows
    .map((row) => ({
      id: row.id,
      symbol: row.symbol,
      name: row.name,
      price: row.price || 0,
      change: row.change || 0,
      icon: row.icon || "",
      decimals: 6,
      liq: row.volume || 0,
    }))
    .filter(sane)
    .sort((a, b) => (b.liq || 0) - (a.liq || 0))
    .slice(0, 20);
}

async function pullCoins() {
  try {
    const server = await loadCoins().catch(() => [] as LiveCoin[]);
    let rows = server.filter(sane);
    if (!rows.length) {
      const res = await fetch(URL, { headers: { accept: "application/json" } });
      if (!res.ok) throw new Error("The coin tape did not come back.");
      const body = (await res.json()) as Array<{
        id?: string;
        symbol?: string;
        name?: string;
        icon?: string;
        usdPrice?: number;
        decimals?: number;
        liquidity?: number;
        stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number };
      }>;
      rows = [];
      for (const row of body) {
        const price = Number(row.usdPrice) || 0;
        const buy = Number(row.stats24h?.buyVolume) || 0;
        const sell = Number(row.stats24h?.sellVolume) || 0;
        const next: LiveCoin = {
          id: row.id || "",
          symbol: row.symbol || "",
          name: row.name || row.symbol || "",
          price,
          change: Number(row.stats24h?.priceChange) || 0,
          icon: row.icon || "",
          decimals: Number.isFinite(Number(row.decimals)) ? Number(row.decimals) : 6,
          liq: buy + sell || Number(row.liquidity) || 0,
        };
        if (sane(next)) rows.push(next);
      }
    }
    rows.sort((a, b) => (b.liq || 0) - (a.liq || 0));
    if (!rows.length) throw new Error("Empty tape.");
    cache = rows.slice(0, 24);
    listeners.forEach((fn) => fn(cache));
  } catch {
    const book = fromTape(tapeNow());
    const next = book.filter(sane).slice(0, 24);
    if (!next.length) return;
    cache = next;
    listeners.forEach((fn) => fn(cache));
  }
}

function listen(fn: (rows: LiveCoin[]) => void) {
  listeners.add(fn);
  if (!timer) {
    void pullCoins().catch(() => undefined);
    timer = window.setInterval(() => void pullCoins().catch(() => undefined), 15_000);
  }
  return () => {
    listeners.delete(fn);
  };
}

export function coinPx(n: number): string {
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toPrecision(3)}`;
}

export function useCoins(): LiveCoin[] {
  const [rows, setRows] = useState<LiveCoin[]>(cache);
  useEffect(() => listen(setRows), []);
  return rows;
}

export function CoinTicker() {
  const navigate = useNavigate();
  const coins = useCoins();
  const [tape, setTape] = useState<TapeRow[]>(() => tapeNow());
  useEffect(() => watchTape(setTape), []);
  const rows = coins.length ? coins : fromTape(tape);
  return (
    <div className="flex h-10 items-center gap-3 overflow-hidden border-y border-white/10 bg-black px-3 lg:hidden">
      <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 font-mono text-[10px] tracking-[0.16em] text-accent-fg uppercase">Live</span>
      <div className="min-w-0 flex-1 overflow-hidden">
        {rows.length === 0 ? (
          <p className="font-mono text-[11px] text-subtle">Pulling the tape…</p>
        ) : (
          <div className="coin-tape flex w-max gap-2">
            {[...rows, ...rows].map((c, i) => (
              <button
                key={`${c.id}-${i}`}
                type="button"
                onClick={() => void navigate({ to: "/invest", search: { desk: "tape", find: c.id } })}
                className="inline-flex items-baseline gap-1.5 rounded-full px-1 font-mono text-[11px]"
              >
                <span className="text-fg">{c.symbol}</span>
                <span className="tabular-nums text-white/80">{coinPx(c.price)}</span>
                <span className={cn("tabular-nums", c.change < 0 ? "text-down" : "text-up")}>
                  {c.change >= 0 ? "+" : ""}
                  {c.change.toFixed(1)}%
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
