/** DFlow quote. The wallet signs the transaction DFlow built. Senda does not hold it. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { impactFromRaw, USDC } from "@/lib/jup-exec";

const DEV = "https://dev-quote-api.dflow.net/order";
const PROD = "https://quote-api.dflow.net/order";

export type DflowQuote = {
  ok: true;
  outAmount: string;
  inAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  venue: string;
  transaction: string | null;
  inputMint: string;
  outputMint: string;
};

function atoms(usd: number, side: "buy" | "sell", price: number, decimals: number) {
  if (side === "sell" && price > 0) return Math.max(1, Math.round((usd / price) * 10 ** decimals));
  return Math.max(1, Math.round(usd * 1e6));
}

type RawOrder = {
  outAmount?: string;
  inAmount?: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string | number;
  transaction?: string;
  venue?: string;
  routePlan?: Array<{ venue?: string; marketName?: string }>;
};

async function pull(url: string, headers: Record<string, string>, inputMint: string, outputMint: string): Promise<DflowQuote | { ok: false; reason: string }> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res) return { ok: false, reason: "DFlow did not answer." };
  if (!res.ok) return { ok: false, reason: `DFlow ${res.status}` };
  const json = (await res.json()) as RawOrder;
  if (!json.outAmount) return { ok: false, reason: "DFlow returned no amount." };
  const impact = impactFromRaw(json.priceImpactPct);
  if (impact > 1) return { ok: false, reason: `DFlow impact is ${impact.toFixed(2)}%. Above the 1% cap. The wallet was not asked to sign.` };
  const named = json.routePlan?.map((row) => row.venue || row.marketName).filter((row): row is string => Boolean(row)) ?? [];
  return {
    ok: true,
    outAmount: String(json.outAmount),
    inAmount: String(json.inAmount || ""),
    otherAmountThreshold: String(json.otherAmountThreshold || json.outAmount),
    priceImpactPct: String(json.priceImpactPct ?? "0"),
    venue: json.venue || named.join(" → ") || "DFlow",
    transaction: json.transaction || null,
    inputMint,
    outputMint,
  };
}

async function order(input: {
  mint: string;
  usd: number;
  side: "buy" | "sell";
  price: number;
  decimals: number;
  owner?: string;
}): Promise<DflowQuote | { ok: false; reason: string }> {
  const amount = atoms(input.usd, input.side, input.price, input.decimals);
  const inputMint = input.side === "buy" ? USDC : input.mint;
  const outputMint = input.side === "buy" ? input.mint : USDC;
  const q = new URLSearchParams({
    inputMint,
    outputMint,
    amount: String(amount),
    slippageBps: "50",
  });
  if (input.owner) q.set("userPublicKey", input.owner);
  const key = process.env.DFLOW_API_KEY;
  const headers: Record<string, string> = { accept: "application/json" };
  const hosts = key ? [PROD, DEV] : [DEV];
  if (key) headers["x-api-key"] = key;
  let last = "DFlow did not answer.";
  for (const host of hosts) {
    const row = await pull(`${host}?${q}`, headers, inputMint, outputMint);
    if (row.ok) return row;
    last = row.reason;
  }
  return { ok: false, reason: last };
}

export async function quoteExact(input: {
  inputMint: string;
  outputMint: string;
  amount: number;
  owner?: string;
}): Promise<DflowQuote | { ok: false; reason: string }> {
  if (!(input.amount > 0)) return { ok: false, reason: "Enter an amount." };
  const q = new URLSearchParams({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: String(Math.floor(input.amount)),
    slippageBps: "50",
  });
  if (input.owner) q.set("userPublicKey", input.owner);
  const key = process.env.DFLOW_API_KEY;
  const headers: Record<string, string> = { accept: "application/json" };
  const hosts = key ? [PROD, DEV] : [DEV];
  if (key) headers["x-api-key"] = key;
  let last = "DFlow did not answer.";
  for (const host of hosts) {
    const row = await pull(`${host}?${q}`, headers, input.inputMint, input.outputMint);
    if (row.ok) return row;
    last = row.reason;
  }
  return { ok: false, reason: last };
}

const bookInput = z.object({
  mint: z.string().min(32).max(48),
  usd: z.number().positive(),
  side: z.enum(["buy", "sell"]),
  price: z.number().nonnegative(),
  decimals: z.number().int().min(0).max(12),
});

export const dflowQuote = createServerFn({ method: "POST" })
  .validator((input: unknown) => bookInput.parse(input))
  .handler(async ({ data }) => order(data));

export const dflowOrder = createServerFn({ method: "POST" })
  .validator((input: unknown) => bookInput.extend({ owner: z.string().min(32).max(48) }).parse(input))
  .handler(async ({ data }) => order(data));

const exactInput = z.object({
  inputMint: z.string().min(32).max(48),
  outputMint: z.string().min(32).max(48),
  amount: z.number().positive(),
  owner: z.string().min(32).max(48).optional(),
});

export const dflowExact = createServerFn({ method: "POST" })
  .validator((input: unknown) => exactInput.parse(input))
  .handler(async ({ data }) => quoteExact(data));

export type DflowEquity = { ticker: string; mint: string; provider: string };

/** Tokenized stocks DFlow will quote. A 404 means this key is not enabled for equities. Nothing is invented. */
export const dflowEquities = createServerFn({ method: "GET" }).handler(async () => {
  const key = process.env.DFLOW_API_KEY?.trim() || "";
  if (!key) return { ok: false as const, error: "DFLOW_API_KEY is not set. The equity list stays closed." };
  const res = await fetch("https://quote-api.dflow.net/equities", {
    headers: { accept: "application/json", "x-api-key": key },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res) return { ok: false as const, error: "DFlow did not answer." };
  if (res.status === 404) return { ok: false as const, error: "This DFlow key is not enabled for equities." };
  if (!res.ok) return { ok: false as const, error: `DFlow ${res.status}` };
  const body = (await res.json()) as DflowEquity[];
  const rows = (Array.isArray(body) ? body : []).filter((row) => row.ticker && row.mint).slice(0, 80);
  return { ok: true as const, rows };
});
