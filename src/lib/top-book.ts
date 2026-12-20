/** Best bid and ask from a Solana perp book. Public. This wallet does not sign it. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type Top = { bid: number; ask: number; bidSize: number; askSize: number; mid: number; spreadBps: number };

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

async function read(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "Senda/1.0" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function pack(bid: number, ask: number, bidSize: number, askSize: number): Top | null {
  if (!(bid > 0) || !(ask > 0) || ask < bid) return null;
  const mid = (bid + ask) / 2;
  return { bid, ask, bidSize, askSize, mid, spreadBps: ((ask - bid) / mid) * 10_000 };
}

async function phoenix(symbol: string): Promise<Top | null> {
  const raw = (await read(`https://perp-api.phoenix.trade/v1/view/orderbook/${encodeURIComponent(symbol)}`)) as {
    bids?: unknown[];
    asks?: unknown[];
  };
  const bid = Array.isArray(raw.bids?.[0]) ? raw.bids[0] as unknown[] : [];
  const ask = Array.isArray(raw.asks?.[0]) ? raw.asks[0] as unknown[] : [];
  return pack(num(bid[0]), num(ask[0]), num(bid[1]), num(ask[1]));
}

async function pacifica(symbol: string): Promise<Top | null> {
  const raw = (await read(`https://api.pacifica.fi/api/v1/book?symbol=${encodeURIComponent(symbol)}`)) as {
    data?: { l?: unknown[] };
  };
  const sides = raw.data?.l;
  const bids = Array.isArray(sides?.[0]) ? sides[0] as Array<{ p?: unknown; a?: unknown }> : [];
  const asks = Array.isArray(sides?.[1]) ? sides[1] as Array<{ p?: unknown; a?: unknown }> : [];
  return pack(num(bids[0]?.p), num(asks[0]?.p), num(bids[0]?.a), num(asks[0]?.a));
}

export const topOfBook = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    venue: z.enum(["phoenix", "pacifica"]),
    symbol: z.string().regex(/^[A-Za-z0-9]{1,16}$/),
  }).parse(input))
  .handler(async ({ data }): Promise<Top | null> => {
    try {
      return data.venue === "phoenix" ? await phoenix(data.symbol) : await pacifica(data.symbol);
    } catch {
      return null;
    }
  });
