/** Same dollars, asked at each venue on its own. A miss stays a miss. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { quoteRoute } from "@/lib/jup-sign";
import { readMeteoraPair } from "@/lib/meteora-liq";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const KAMINO = "https://api.kamino.finance/kamino-market/5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua/reserves/metrics";

export type MoneyVenue = {
  id: "jupiter" | "raydium" | "orca" | "meteora" | "kamino";
  name: string;
  kind: "router" | "pool" | "lend";
  ok: boolean;
  error: string;
  solPx: number | null;
  solOut: number | null;
  impactPct: number | null;
  tvl: number | null;
  apy: number | null;
  note: string;
};

export type VenueTape = { usd: number; rows: MoneyVenue[] };

function miss(id: MoneyVenue["id"], name: string, kind: MoneyVenue["kind"], error: string): MoneyVenue {
  return { id, name, kind, ok: false, error, solPx: null, solOut: null, impactPct: null, tvl: null, apy: null, note: "" };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function jupiter(usd: number): Promise<MoneyVenue> {
  const quote = await quoteRoute({ inputMint: USDC, outputMint: SOL, amountRaw: Math.floor(usd * 1e6), outDecimals: 9 });
  if (!(quote.outUi > 0)) return miss("jupiter", "Jupiter", "router", "Jupiter did not quote.");
  return {
    id: "jupiter",
    name: "Jupiter",
    kind: "router",
    ok: true,
    error: "",
    solPx: usd / quote.outUi,
    solOut: quote.outUi,
    impactPct: quote.impact,
    tvl: null,
    apy: null,
    note: "A fill for this size.",
  };
}

async function raydium(): Promise<MoneyVenue> {
  const url = `https://api-v3.raydium.io/pools/info/mint?mint1=${SOL}&mint2=${USDC}&poolType=all&poolSortField=liquidity&sortType=desc&pageSize=1&page=1`;
  const body = (await getJson(url)) as { data?: { data?: Array<{ tvl?: number; price?: number; mintA?: { address?: string } }> } };
  const row = body.data?.data?.[0];
  const raw = Number(row?.price);
  const solPx = row?.mintA?.address === SOL ? raw : raw > 0 ? 1 / raw : 0;
  if (!(solPx > 0)) return miss("raydium", "Raydium", "pool", "Raydium did not return a SOL/USDC pool.");
  return {
    id: "raydium",
    name: "Raydium",
    kind: "pool",
    ok: true,
    error: "",
    solPx,
    solOut: null,
    impactPct: null,
    tvl: Number(row?.tvl) > 0 ? Number(row?.tvl) : null,
    apy: null,
    note: "Pool print. Not a fill for this size.",
  };
}

async function orca(): Promise<MoneyVenue> {
  const url = `https://api.orca.so/v2/solana/pools?tokenA=${SOL}&tokenB=${USDC}&size=20&sortBy=tvl&sortDirection=desc`;
  const body = (await getJson(url)) as { data?: Array<{ tokenMintA?: string; tokenMintB?: string; price?: number; tvlUsdc?: number }> };
  const row = (body.data || []).find((item) => {
    const pair = new Set([item.tokenMintA, item.tokenMintB]);
    return pair.has(SOL) && pair.has(USDC) && Number(item.price) > 0;
  });
  if (!row) return miss("orca", "Orca", "pool", "Orca did not return a SOL/USDC pool.");
  const raw = Number(row.price);
  const solPx = row.tokenMintA === SOL ? raw : raw > 0 ? 1 / raw : 0;
  if (!(solPx > 0)) return miss("orca", "Orca", "pool", "Orca did not price SOL.");
  const tvl = Number(row.tvlUsdc);
  return {
    id: "orca",
    name: "Orca",
    kind: "pool",
    ok: true,
    error: "",
    solPx,
    solOut: null,
    impactPct: null,
    tvl: tvl > 0 ? tvl : null,
    apy: null,
    note: "Pool print. Not a fill for this size.",
  };
}

async function meteora(): Promise<MoneyVenue> {
  const depth = await readMeteoraPair({ mintA: SOL, mintB: USDC, symbolA: "SOL", symbolB: "USDC" });
  if (!depth.ok) return miss("meteora", "Meteora", "pool", depth.reason);
  const raw = depth.topPrice;
  const solPx = raw > 2 ? raw : raw > 0 ? 1 / raw : 0;
  if (!(solPx > 0)) return miss("meteora", "Meteora", "pool", "Meteora did not price SOL.");
  return {
    id: "meteora",
    name: "Meteora",
    kind: "pool",
    ok: true,
    error: "",
    solPx,
    solOut: null,
    impactPct: null,
    tvl: depth.topTvl > 0 ? depth.topTvl : null,
    apy: null,
    note: "Deepest SOL/USDC DLMM. Not a fill for this size.",
  };
}

async function kamino(): Promise<MoneyVenue> {
  const rows = (await getJson(KAMINO)) as Array<{ liquidityToken?: string; supplyApy?: string | number; totalSupplyUsd?: string | number }>;
  const usdc = rows
    .filter((row) => row.liquidityToken === "USDC" && Number(row.totalSupplyUsd) > 0)
    .sort((a, b) => Number(b.totalSupplyUsd) - Number(a.totalSupplyUsd))[0];
  if (!usdc) return miss("kamino", "Kamino", "lend", "Kamino did not return a USDC reserve.");
  const apy = Number(usdc.supplyApy);
  return {
    id: "kamino",
    name: "Kamino",
    kind: "lend",
    ok: Number.isFinite(apy),
    error: Number.isFinite(apy) ? "" : "Kamino did not return a supply rate.",
    solPx: null,
    solOut: null,
    impactPct: null,
    tvl: Number(usdc.totalSupplyUsd) || null,
    apy: Number.isFinite(apy) ? apy : null,
    note: "Supply rate on the largest USDC reserve. Not a price for this size.",
  };
}

async function one(id: MoneyVenue["id"], usd: number): Promise<MoneyVenue> {
  try {
    if (id === "jupiter") return await jupiter(usd);
    if (id === "raydium") return await raydium();
    if (id === "orca") return await orca();
    if (id === "meteora") return await meteora();
    return await kamino();
  } catch (e) {
    const name = id === "jupiter" ? "Jupiter" : id === "raydium" ? "Raydium" : id === "orca" ? "Orca" : id === "meteora" ? "Meteora" : "Kamino";
    const kind = id === "jupiter" ? "router" : id === "kamino" ? "lend" : "pool";
    const message = e instanceof Error ? e.message : "did not answer";
    return miss(id, name, kind, `${name} ${message}`);
  }
}

/** Each venue is asked on its own. A refusal is kept. It is not stored as a zero price. */
export async function readVenues(usd: number): Promise<VenueTape> {
  const ids: MoneyVenue["id"][] = ["jupiter", "raydium", "orca", "meteora", "kamino"];
  const rows = await Promise.all(ids.map((id) => one(id, usd)));
  return { usd, rows };
}

export const readMoneyVenues = createServerFn({ method: "POST" })
  .validator(z.object({ usd: z.number().positive().max(5000) }))
  .handler(async ({ data }) => readVenues(data.usd));
