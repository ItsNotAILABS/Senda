/** Executable Jupiter prices at a size, next to the official FX print. Not a swap tape. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchQuote, outUi } from "@/lib/jup-exec";
import { cachedJson } from "@/lib/net-cache";

export type PegName = {
  symbol: string;
  name: string;
  mint: string;
  book: "Stables" | "FX";
  ccy: "USD" | "EUR" | "GBP" | "CHF" | "MXN" | "NGN";
};

export const PEGS: PegName[] = [
  { symbol: "USDC", name: "Circle dollar", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", book: "Stables", ccy: "USD" },
  { symbol: "USDT", name: "Tether", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", book: "Stables", ccy: "USD" },
  { symbol: "PYUSD", name: "PayPal dollar", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", book: "Stables", ccy: "USD" },
  { symbol: "USDG", name: "Global dollar", mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", book: "Stables", ccy: "USD" },
  { symbol: "USD1", name: "USD1", mint: "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", book: "Stables", ccy: "USD" },
  { symbol: "CASH", name: "Phantom Cash", mint: "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", book: "Stables", ccy: "USD" },
  { symbol: "USDS", name: "Sky dollar", mint: "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", book: "Stables", ccy: "USD" },
  { symbol: "JupUSD", name: "Jupiter dollar", mint: "JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD", book: "Stables", ccy: "USD" },
  { symbol: "EURC", name: "Euro", mint: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", book: "FX", ccy: "EUR" },
  { symbol: "VGBP", name: "Pound", mint: "5H4voZhzySsVvwVYDAKku8MZGuYBC7cXaBKDPW4YHWW1", book: "FX", ccy: "GBP" },
  { symbol: "VCHF", name: "Swiss franc", mint: "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", book: "FX", ccy: "CHF" },
  { symbol: "MXNe", name: "Mexican peso", mint: "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa", book: "FX", ccy: "MXN" },
  { symbol: "cNGN", name: "Naira", mint: "3jiqwBQVRC5zRwHyqvnkQurebJ5RNxg3F5fXMwaxgkv8", book: "FX", ccy: "NGN" },
];

const SIZES = [100, 1_000, 10_000];

export type SizeRow = { usd: number; buy: number; sell: number };

export type PegLadder = {
  symbol: string;
  mint: string;
  ccy: string;
  official: number;
  rows: SizeRow[];
  note: string;
};

async function officialRates(): Promise<Record<string, number>> {
  const r = await cachedJson("https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,CHF,MXN", 60_000);
  const rates = r.ok ? ((r.body as { rates?: Record<string, number> }).rates || {}) : {};
  const out: Record<string, number> = { USD: 1 };
  for (const ccy of ["EUR", "GBP", "CHF", "MXN"]) {
    const perDollar = Number(rates[ccy]);
    if (perDollar > 0) out[ccy] = 1 / perDollar;
  }
  return out;
}

function priceOf(quote: Awaited<ReturnType<typeof fetchQuote>>, usd: number, side: "buy" | "sell"): number {
  if (!quote || "error" in quote) return 0;
  const tokens = side === "buy" ? outUi(quote, 6) : usd;
  const paid = side === "buy" ? usd : outUi(quote, 6);
  if (!(tokens > 0) || !(paid > 0)) return 0;
  return paid / tokens;
}

export async function readPeg(mint: string): Promise<PegLadder | null> {
  const name = PEGS.find((row) => row.mint === mint);
  if (!name) return null;
  const rates = await officialRates();
  const official = rates[name.ccy] || 0;
  const rows: SizeRow[] = [];
  for (const usd of SIZES) {
    const tokens = name.ccy === "USD" || !(official > 0) ? usd : usd / official;
    const [buy, sell] = await Promise.all([
      fetchQuote(name.mint, usd, "buy").catch(() => ({ error: "no" })),
      fetchQuote(name.mint, tokens, "sell").catch(() => ({ error: "no" })),
    ]);
    rows.push({ usd, buy: priceOf(buy, usd, "buy"), sell: priceOf(sell, tokens, "sell") });
  }
  const note = official > 0
    ? `${name.ccy} official is $${official.toFixed(official >= 10 ? 4 : 4)} per token. The rows are what Jupiter will actually trade.`
    : `No official ${name.ccy} print on this pass. The rows are still the Jupiter trade.`;
  return { symbol: name.symbol, mint: name.mint, ccy: name.ccy, official, rows, note };
}

export const pegLadder = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ mint: z.string() }).parse(input))
  .handler(async ({ data }) => readPeg(data.mint));
