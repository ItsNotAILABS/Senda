/** Public perp marks. OKX and dYdX answered. This wallet does not sign either. */

import { createServerFn } from "@tanstack/react-start";

export type DerivRow = { symbol: string; name: string; price: number; change: number; href: string };

async function read(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "Senda/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export const cexPerps = createServerFn({ method: "GET" }).handler(async (): Promise<{ okx: DerivRow[]; dydx: DerivRow[] }> => {
  const [okx, dydx] = await Promise.all([
    read("https://www.okx.com/api/v5/market/tickers?instType=SWAP").catch(() => ({})),
    read("https://indexer.dydx.trade/v4/perpetualMarkets").catch(() => ({})),
  ]);
  const okxRows = Array.isArray((okx as { data?: unknown[] }).data) ? (okx as { data: Array<Record<string, unknown>> }).data : [];
  const okxBook = okxRows
    .map((row) => {
      const id = String(row.instId ?? "");
      const price = num(row.last);
      const open = num(row.open24h);
      if (!id.endsWith("-USDT-SWAP") || !(price > 0)) return null;
      const symbol = id.replace("-USDT-SWAP", "");
      return {
        symbol,
        name: `${symbol} perpetual`,
        price,
        change: open > 0 ? ((price - open) / open) * 100 : 0,
        href: `https://www.okx.com/trade-swap/${id.toLowerCase()}`,
        vol: num(row.volCcy24h) * price,
      };
    })
    .filter((row): row is DerivRow & { vol: number } => !!row)
    .sort((a, b) => b.vol - a.vol)
    .slice(0, 120)
    .map(({ vol: _vol, ...row }) => row);

  const markets = (dydx as { markets?: Record<string, Record<string, unknown>> }).markets ?? {};
  const dydxBook = Object.values(markets)
    .map((row) => {
      const ticker = String(row.ticker ?? "");
      const price = num(row.oraclePrice);
      const delta = num(row.priceChange24H);
      if (!ticker || !(price > 0) || String(row.status ?? "ACTIVE") === "PAUSED") return null;
      const prev = price - delta;
      return {
        symbol: ticker.replace("-USD", ""),
        name: `${ticker} perpetual`,
        price,
        change: prev > 0 ? (delta / prev) * 100 : 0,
        href: `https://dydx.trade/trade/${ticker}`,
        vol: num(row.volume24H),
      };
    })
    .filter((row): row is DerivRow & { vol: number } => !!row)
    .sort((a, b) => b.vol - a.vol)
    .slice(0, 120)
    .map(({ vol: _vol, ...row }) => row);

  return { okx: okxBook, dydx: dydxBook };
});

/** Solana perp protocols whose public mark answered. This ticket does not sign them. */
export const solPerps = createServerFn({ method: "GET" }).handler(async (): Promise<{ pacifica: DerivRow[]; phoenix: DerivRow[] }> => {
  const [pac, phx] = await Promise.all([
    read("https://api.pacifica.fi/api/v1/info/prices").catch(() => ({})),
    read("https://perp-api.phoenix.trade/v1/view/exchange/markets").catch(() => []),
  ]);
  const pacRows = Array.isArray((pac as { data?: unknown[] }).data) ? (pac as { data: Array<Record<string, unknown>> }).data : [];
  const pacifica = pacRows
    .map((row) => {
      const symbol = String(row.symbol ?? "");
      const price = num(row.mark);
      const prev = num(row.yesterday_price);
      if (!symbol || !(price > 0)) return null;
      return {
        symbol,
        name: `${symbol} perpetual`,
        price,
        change: prev > 0 ? ((price - prev) / prev) * 100 : 0,
        href: `https://app.pacifica.fi/trade/${encodeURIComponent(symbol)}`,
        vol: num(row.volume_24h),
      };
    })
    .filter((row): row is DerivRow & { vol: number } => !!row)
    .sort((a, b) => b.vol - a.vol)
    .map(({ vol: _vol, ...row }) => row);

  const markets = Array.isArray(phx) ? (phx as Array<Record<string, unknown>>) : [];
  const picked = markets
    .filter((row) => String(row.marketStatus ?? "") === "active" && String(row.symbol ?? ""))
    .sort((a, b) => {
      const ac = String((a.metadata as { assetClass?: string } | undefined)?.assetClass ?? "");
      const bc = String((b.metadata as { assetClass?: string } | undefined)?.assetClass ?? "");
      return (ac === "crypto" ? 0 : 1) - (bc === "crypto" ? 0 : 1);
    })
    .slice(0, 36);
  const marked = await Promise.all(
    picked.map(async (row) => {
      const symbol = String(row.symbol);
      const mark = (await read(`https://perp-api.phoenix.trade/v1/market/${encodeURIComponent(symbol)}/mark-price`).catch(() => null)) as {
        markPrice?: { price?: unknown };
      } | null;
      const price = num(mark?.markPrice?.price);
      if (!(price > 0)) return null;
      const name = String((row.metadata as { name?: string } | undefined)?.name || symbol);
      return { symbol, name: `${name} perpetual`, price, change: 0, href: `https://phoenix.trade/trade/${encodeURIComponent(symbol)}` };
    }),
  );
  return { pacifica, phoenix: marked.filter((row): row is DerivRow => !!row) };
});

