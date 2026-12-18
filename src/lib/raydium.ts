/** Raydium's own pools. Jupiter already searches them. This quote is Raydium alone, so a better pool is not hidden inside the aggregator. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const SOL = "So11111111111111111111111111111111111111112";
const COMPUTE = "https://transaction-v1.raydium.io/compute/swap-base-in";
const BUILD = "https://transaction-v1.raydium.io/transaction/swap-base-in";

export type RayQuote = {
  ok: true;
  outAmount: string;
  inAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  venue: string;
  transaction: string | null;
  transactions: string[];
};

type Compute = {
  success?: boolean;
  data?: {
    outputAmount?: string;
    inputAmount?: string;
    otherAmountThreshold?: string;
    priceImpactPct?: number;
    routePlan?: unknown[];
  };
};

async function buildTx(owner: string, swapResponse: unknown, inputMint: string, outputMint: string): Promise<string[]> {
  const res = await fetch(BUILD, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json", origin: "https://raydium.io" },
    body: JSON.stringify({
      wallet: owner,
      swapResponse,
      txVersion: "V0",
      computeUnitPriceMicroLamports: "1000",
      wrapSol: inputMint === SOL,
      unwrapSol: outputMint === SOL,
    }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res?.ok) return [];
  const json = (await res.json()) as { success?: boolean; data?: { transaction?: string } | Array<{ transaction?: string }> };
  if (!json.success || !json.data) return [];
  const rows = Array.isArray(json.data) ? json.data : [json.data];
  return rows.map((row) => row.transaction || "").filter((row) => row.length > 20);
}

export async function quoteRaydium(input: {
  inputMint: string;
  outputMint: string;
  amount: number;
  owner?: string;
}): Promise<RayQuote | { ok: false; reason: string }> {
  const amount = Math.floor(input.amount);
  if (!(amount > 0) || input.inputMint === input.outputMint || input.inputMint.length < 32 || input.outputMint.length < 32) {
    return { ok: false, reason: "That pair is not two different mints." };
  }
  const q = new URLSearchParams({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: String(amount),
    slippageBps: "50",
    txVersion: "V0",
  });
  const res = await fetch(`${COMPUTE}?${q}`, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res) return { ok: false, reason: "Raydium did not answer." };
  if (!res.ok) return { ok: false, reason: `Raydium ${res.status}` };
  const json = (await res.json()) as Compute;
  const outAmount = json.data?.outputAmount;
  if (!json.success || !outAmount) return { ok: false, reason: "Raydium had no pool for this pair." };
  const impactPct = Math.abs(Number(json.data?.priceImpactPct || 0));
  if (impactPct > 1) return { ok: false, reason: `Raydium impact is ${impactPct.toFixed(2)}%. Above the 1% cap. The wallet was not asked to sign.` };
  const hops = json.data?.routePlan?.length ?? 1;
  const transactions = input.owner ? await buildTx(input.owner, json, input.inputMint, input.outputMint) : [];
  return {
    ok: true,
    outAmount,
    inAmount: json.data?.inputAmount || String(amount),
    otherAmountThreshold: json.data?.otherAmountThreshold || outAmount,
    priceImpactPct: String(impactPct),
    venue: hops > 1 ? `Raydium · ${hops} pools` : "Raydium",
    transaction: transactions[0] || null,
    transactions,
  };
}

export const raydiumSwap = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        inputMint: z.string().min(32).max(48),
        outputMint: z.string().min(32).max(48),
        amount: z.number().positive().max(1e15),
        owner: z.string().min(32).max(48).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => quoteRaydium(data));
