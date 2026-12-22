/** Jupiter Perps on Solana. SOL, ETH, and BTC. Phantom signs the transaction Jupiter builds. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pyJson } from "@/lib/host-engine";
import type { LeverageIntent, LeverageQuote } from "@/lib/leverage-review";

const BASE = "https://perps-api.jup.ag/v1";
const HEADERS = {
  accept: "application/json",
  "content-type": "application/json",
  "x-perps-api-version": "v2",
};

export const JUP_PERPS = [
  { asset: "SOL", pair: "SOL-USD", mint: "So11111111111111111111111111111111111111112" },
  { asset: "ETH", pair: "ETH-USD", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs" },
  { asset: "BTC", pair: "BTC-USD", mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh" },
] as const;

export type JupAsset = (typeof JUP_PERPS)[number]["asset"];

export type JupPerpMarket = {
  asset: JupAsset;
  pair: string;
  mint: string;
  price: number | null;
  change: number | null;
};

function usdRaw(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return n / 1e6;
}

async function post(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { message: text.slice(0, 180) };
  }
  if (!res.ok) {
    const message = typeof parsed.message === "string" ? parsed.message : `Jupiter perps ${res.status}`;
    throw new Error(message);
  }
  return parsed;
}

export const jupPerpBook = createServerFn({ method: "GET" }).handler(async (): Promise<JupPerpMarket[]> => {
  const rows = await Promise.all(
    JUP_PERPS.map(async (pair) => {
      try {
        const res = await fetch(`${BASE}/market-stats?mint=${pair.mint}`, {
          headers: { accept: "application/json", "x-perps-api-version": "v2" },
          signal: AbortSignal.timeout(8000),
        });
        const body = (await res.json()) as { price?: string; priceChange24H?: string };
        const price = Number(body.price);
        const change = Number(body.priceChange24H);
        return { ...pair, price: price > 0 ? price : null, change: Number.isFinite(change) ? change : null };
      } catch {
        return { ...pair, price: null, change: null };
      }
    }),
  );
  return rows;
});

type Rejected = { ok: false; error: string };

function increaseBuilder(maxLeverage: 20 | 50) {
  return async ({ data }: { data: LeverageIntent }) => {
    const intent = { ...data, maxLeverage };
    const admission = await pyJson("senda_risk", JSON.stringify({ op: "leverage_input", intent })) as
      Rejected | { ok: true; payload: Record<string, string> };
    if (!admission.ok) throw new Error(admission.error);
    const body = await post("/positions/increase", admission.payload);
    const tx = typeof body.serializedTxBase64 === "string" ? body.serializedTxBase64 : "";
    if (!tx) throw new Error("Jupiter did not build the position.");
    const review = await pyJson("senda_risk", JSON.stringify({ op: "leverage_review", intent, quote: body.quote })) as
      Rejected | { ok: true; quote: LeverageQuote };
    if (!review.ok) throw new Error(review.error);
    return { tx, quote: review.quote };
  };
}

const increaseInput = (maxLeverage: 20 | 50) => z.object({
  owner: z.string().min(32).max(44),
  asset: z.enum(["SOL", "ETH", "BTC"]),
  side: z.enum(["long", "short"]),
  collateral: z.number().min(10).max(5000),
  leverage: z.number().min(1.1).max(maxLeverage),
});

export const jupPerpOpen = createServerFn({ method: "POST" })
  .validator((input: unknown) => increaseInput(20).parse(input))
  .handler(increaseBuilder(20));

export const jupPerpDeskOpen = createServerFn({ method: "POST" })
  .validator((input: unknown) => increaseInput(50).parse(input))
  .handler(increaseBuilder(50));

export type JupPosition = {
  pubkey: string;
  asset: string;
  side: "long" | "short";
  leverage: number;
  size: number;
  collateral: number;
  entry: number;
  mark: number;
  liq: number;
  pnl: number;
};

export const jupPerpPositions = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ owner: z.string().min(32).max(50) }).parse(input))
  .handler(async ({ data }): Promise<JupPosition[]> => {
    const res = await fetch(`${BASE}/positions?walletAddress=${data.owner}`, {
      headers: { accept: "application/json", "x-perps-api-version": "v2" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { dataList?: Array<Record<string, string>> };
    return (body.dataList ?? []).map((row) => ({
      pubkey: String(row.positionPubkey ?? ""),
      asset: String(row.asset ?? ""),
      side: row.side === "short" ? "short" : "long",
      leverage: Number(row.leverage) > 1000 ? Number(row.leverage) / 1e6 : Number(row.leverage) || 0,
      size: usdRaw(row.sizeUsd),
      collateral: usdRaw(row.collateralUsd),
      entry: usdRaw(row.entryPriceUsd),
      mark: usdRaw(row.markPriceUsd),
      liq: usdRaw(row.liquidationPriceUsd),
      pnl: usdRaw(row.pnlAfterFeesUsd),
    }));
  });

export const jupPerpClose = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ position: z.string().min(32).max(50) }).parse(input))
  .handler(async ({ data }) => {
    const body = await post("/positions/decrease", {
      positionPubkey: data.position,
      receiveToken: "USDC",
      entirePosition: true,
      maxSlippageBps: "100",
    });
    const tx = typeof body.serializedTxBase64 === "string" ? body.serializedTxBase64 : "";
    if (!tx) throw new Error("Jupiter did not build the close.");
    return { tx };
  });
