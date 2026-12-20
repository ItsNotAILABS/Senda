/** Live Meteora DLMM depth for one pair. Read-only. Senda does not hold these reserves. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const API = "https://dlmm.datapi.meteora.ag/pools";

type Pool = {
  address?: string;
  name?: string;
  tvl?: number;
  dynamic_fee_pct?: number;
  token_x?: { address?: string; symbol?: string };
  token_y?: { address?: string; symbol?: string };
  token_x_amount?: number;
  token_y_amount?: number;
  volume?: { "24h"?: number };
  current_price?: number;
};

export type MeteoraDepth = {
  ok: true;
  pair: string;
  pools: number;
  listed: number;
  tvl: number;
  volume24h: number;
  top: string;
  topX: string;
  topY: string;
  topTvl: number;
  topFee: number;
  topVol: number;
  topPrice: number;
};

export async function readMeteoraPair(input: { mintA: string; mintB: string; symbolA: string; symbolB: string }): Promise<MeteoraDepth | { ok: false; reason: string }> {
  const want = new Set([input.mintA, input.mintB]);
  const q = new URLSearchParams({ query: `${input.symbolA}-${input.symbolB}`, sort_by: "tvl:desc", page_size: "20" });
  const res = await fetch(`${API}?${q}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res) return { ok: false, reason: "Meteora did not answer." };
  if (!res.ok) return { ok: false, reason: `Meteora ${res.status}` };
  const json = (await res.json()) as { total?: number; data?: Pool[] };
  const rows = (json.data ?? []).filter((pool) => {
    const mints = new Set([pool.token_x?.address, pool.token_y?.address]);
    return mints.has(input.mintA) && mints.has(input.mintB) && want.size === 2;
  });
  if (!rows.length) return { ok: false, reason: "No Meteora pool for this pair." };
  const top = rows[0];
  return {
    ok: true,
    pair: `${input.symbolA}-${input.symbolB}`,
    pools: rows.length,
    listed: json.total ?? rows.length,
    tvl: rows.reduce((sum, pool) => sum + (Number(pool.tvl) || 0), 0),
    volume24h: rows.reduce((sum, pool) => sum + (Number(pool.volume?.["24h"]) || 0), 0),
    top: top.address || "",
    topX: top.token_x?.address || "",
    topY: top.token_y?.address || "",
    topTvl: Number(top.tvl) || 0,
    topFee: Number(top.dynamic_fee_pct) || 0,
    topVol: Number(top.volume?.["24h"]) || 0,
    topPrice: Number(top.current_price) || 0,
  };
}

export type MeteoraPool = {
  ok: true;
  address: string;
  name: string;
  tvl: number;
  volume24h: number;
  price: number;
};

export async function readMeteoraPool(address: string): Promise<MeteoraPool | { ok: false; reason: string }> {
  if (address.length < 32) return { ok: false, reason: "That is not a pool address." };
  const res = await fetch(`${API}/${address}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res) return { ok: false, reason: "Meteora did not answer." };
  if (!res.ok) return { ok: false, reason: `Meteora ${res.status}` };
  const pool = (await res.json()) as Pool;
  if (!(Number(pool.tvl) > 0)) return { ok: false, reason: "Meteora did not return this pool." };
  return {
    ok: true,
    address,
    name: pool.name || "Meteora",
    tvl: Number(pool.tvl) || 0,
    volume24h: Number(pool.volume?.["24h"]) || 0,
    price: Number(pool.current_price) || 0,
  };
}

export const meteoraPool = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(48) }).parse(input))
  .handler(async ({ data }) => readMeteoraPool(data.address));

export type MeteoraBoard = {
  ok: true;
  rows: Array<{ name: string; address: string; tvl: number; volume24h: number; fee: number }>;
};

/** Deepest Meteora DLMM pools right now. Read-only. Not a balance. */
export const meteoraBoard = createServerFn({ method: "GET" }).handler(async (): Promise<MeteoraBoard | { ok: false; reason: string }> => {
  const q = new URLSearchParams({ sort_by: "tvl:desc", page_size: "6" });
  const res = await fetch(`${API}?${q}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res) return { ok: false, reason: "Meteora did not answer." };
  if (!res.ok) return { ok: false, reason: `Meteora ${res.status}` };
  const json = (await res.json()) as { data?: Pool[] };
  const rows = (json.data ?? [])
    .map((pool) => ({
      name: pool.name || `${pool.token_x?.symbol || "—"}-${pool.token_y?.symbol || "—"}`,
      address: pool.address || "",
      tvl: Number(pool.tvl) || 0,
      volume24h: Number(pool.volume?.["24h"]) || 0,
      fee: Number(pool.dynamic_fee_pct) || 0,
    }))
    .filter((pool) => pool.address && pool.tvl > 0)
    .slice(0, 6);
  if (!rows.length) return { ok: false, reason: "Meteora returned no pools." };
  return { ok: true, rows };
});
