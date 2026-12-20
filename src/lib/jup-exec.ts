/** Live Jupiter quotes. Senda is agent — we do not warehouse the other side. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { BUILD } from "@/lib/build-stamp";
import { jupAuthHeaders } from "@/lib/jup-key";
import { MINT_PATTERN, readIndicativeTicket } from "@/lib/jup-quote-intent.mjs";

function jupHeaders(url: string): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json", "user-agent": `Senda/${BUILD}`, ...jupAuthHeaders(url) };
  return headers;
}

export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const QUOTE_URLS = [
  (qs: string) => `https://public.jupiterapi.com/quote?${qs}`,
  (qs: string) => `https://lite-api.jup.ag/swap/v1/quote?${qs}`,
  (qs: string) => `https://api.jup.ag/swap/v1/quote?${qs}`,
];

export type JupQuote = {
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  slippageBps: number;
  route: string[];
  swapUsdValue: string | null;
  inMint: string;
  outMint: string;
  side: "buy" | "sell";
  inputDecimals?: number;
  outputDecimals?: number | null;
};

function routeLabels(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const plan = (raw as { routePlan?: Array<{ swapInfo?: { label?: string } }> }).routePlan;
  if (!Array.isArray(plan)) return [];
  return plan.map((p) => p.swapInfo?.label || "DEX").filter(Boolean);
}

const MAINNET_GENESIS = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const TOKEN_PROGRAMS = new Set([
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
]);
const mintPrecision = new Map<string, number>();

async function verifiedMintDecimals(mint: string): Promise<number> {
  const cached = mintPrecision.get(mint);
  if (cached !== undefined) return cached;
  const rpc = new URL(process.env.SENDA_SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com");
  if (rpc.protocol !== "https:" || rpc.username || rpc.password || rpc.hash) {
    throw new Error("Mint precision service is unavailable.");
  }
  async function call(method: string, params: unknown[]) {
    const response = await fetch(rpc, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(4000), redirect: "error",
    });
    if (!response.ok) throw new Error("Mint precision service is unavailable.");
    const body = await response.json();
    if (body.error) throw new Error("Mint precision service is unavailable.");
    return body.result;
  }
  if (await call("getGenesisHash", []) !== MAINNET_GENESIS) throw new Error("Mint RPC is not Solana mainnet.");
  const result = await call("getAccountInfo", [mint, { encoding: "jsonParsed", commitment: "confirmed" }]);
  const account = result?.value;
  const parsed = account?.data?.parsed;
  const decimals: unknown = parsed?.info?.decimals;
  if (!TOKEN_PROGRAMS.has(account?.owner) || parsed?.type !== "mint" ||
      typeof decimals !== "number" || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("Mint precision could not be verified.");
  }
  if (mintPrecision.size >= 256) mintPrecision.clear();
  mintPrecision.set(mint, decimals);
  return decimals;
}

export async function fetchQuote(mint: string, usd: number, side: "buy" | "sell"): Promise<JupQuote | { error: string }> {
  const readQuote = async ({ inputMint, outputMint, amount, slippageBps }: {
    inputMint: string; outputMint: string; amount: string; slippageBps: number;
  }) => {
    const qs = new URLSearchParams({
      inputMint, outputMint, amount, slippageBps: String(slippageBps),
      swapMode: "ExactIn", restrictIntermediateTokens: "true",
    });
    // Require Jupiter to echo both mints and exact raw intent. The existing CLI
    // priced response lacks mint bindings and is not proof for this ticket.
    const url = `https://api.jup.ag/swap/v1/quote?${qs}`;
    const response = await fetch(url, {
      headers: jupHeaders(url), signal: AbortSignal.timeout(8500), redirect: "error",
    });
    if (!response.ok) {
      throw new Error(response.status === 429 ? "Jupiter is busy. Wait a moment." : "Jupiter quote unavailable.");
    }
    return response.json();
  };
  try {
    const { quote, inputDecimals, outputDecimals } = await readIndicativeTicket(
      { mint, usd, side }, { readQuote, readDecimals: verifiedMintDecimals },
    );
    return {
      inAmount: quote.inAmount, outAmount: quote.outAmount, otherAmountThreshold: quote.otherAmountThreshold,
      priceImpactPct: quote.priceImpactPct, slippageBps: quote.slippageBps, route: routeLabels(quote),
      swapUsdValue: typeof quote.swapUsdValue === "string" ? quote.swapUsdValue : null,
      inMint: quote.inputMint, outMint: quote.outputMint, side, inputDecimals, outputDecimals,
    };
  } catch {
    return { error: "No verified price preview is available for this size." };
  }
}

export const quoteJup = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        mint: z.string().regex(MINT_PATTERN),
        usd: z.number().positive().max(1_000_000),
        side: z.enum(["buy", "sell"]),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<JupQuote | { error: string }> => fetchQuote(data.mint, data.usd, data.side));

/** Same quote, fetched here, so a browser that cannot reach Jupiter still gets the route. The body is a string because the raw Jupiter object is not a typed serializable map. */
export const relayQuote = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        inputMint: z.string().min(32).max(48),
        outputMint: z.string().min(32).max(48),
        amount: z.number().positive().max(1e18),
        slippageBps: z.number().int().min(1).max(5_000).optional(),
        onlyDirect: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: true; quote: string } | { ok: false; error: string }> => {
    const slip = data.slippageBps ?? 100;
    const direct = data.onlyDirect ? "&onlyDirectRoutes=true" : "";
    const base = `inputMint=${data.inputMint}&outputMint=${data.outputMint}&amount=${Math.floor(data.amount)}&slippageBps=${slip}`;
    let last = "Jupiter did not quote.";
    for (const restrict of [true, false]) {
      const qs = `${base}${restrict ? "&restrictIntermediateTokens=true" : ""}${direct}`;
      for (const url of QUOTE_URLS) {
        try {
          const res = await fetch(url(qs), { headers: { accept: "application/json", ...jupAuthHeaders(url(qs)) }, signal: AbortSignal.timeout(8_000) });
          const text = await res.text();
          let quote: { outAmount?: string; error?: string } = {};
          try {
            quote = JSON.parse(text) as { outAmount?: string; error?: string };
          } catch {
            last = res.status === 429 ? "Jupiter is busy. Wait a moment." : "Jupiter did not quote.";
            continue;
          }
          if (!res.ok || !quote.outAmount) {
            last = res.status === 429 ? "Jupiter is busy. Wait a moment." : quote.error || `Jupiter quote ${res.status}`;
            continue;
          }
          return { ok: true, quote: text };
        } catch {
          last = "Jupiter did not quote.";
        }
      }
    }
    return { ok: false, error: last };
  });

export function outUi(q: JupQuote, decimals = 6): number {
  return Number(q.outAmount) / 10 ** decimals;
}

export function inUi(q: JupQuote, decimals = 6): number {
  return Number(q.inAmount) / 10 ** decimals;
}

export function jupFillUrl(mint: string, side: "buy" | "sell"): string {
  return side === "buy"
    ? `https://jup.ag/swap/${USDC}-${mint}`
    : `https://jup.ag/swap/${mint}-${USDC}`;
}

/** Jupiter sends a fraction at or under 1, and a percent when the number is already above 1. */
export function impactFromRaw(priceImpactPct: string | number | undefined | null): number {
  const n = Math.abs(Number(priceImpactPct) || 0);
  return n > 1 ? n : n * 100;
}

export function impactPct(q: JupQuote): number {
  return impactFromRaw(q.priceImpactPct);
}
