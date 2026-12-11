/** Pay a person on an app they already have. Base USDC goes to escrow. Senda does not sign and does not keep the handle. */

import { createServerFn } from "@tanstack/react-start";
import { createPeer, isPeerError, usdc } from "@zkp2p/sdk";
import { z } from "zod";

function peer() {
  return createPeer({ environment: "production", referrer: "senda" });
}

function fail(error: unknown): never {
  if (isPeerError(error)) throw new Error(error.remediation || error.message);
  throw error instanceof Error ? error : new Error("The payout did not build.");
}

export const personApps = createServerFn({ method: "GET" }).handler(async () => {
  const caps = peer().sell.capabilities();
  return {
    chainId: caps.chainId,
    token: caps.token,
    signs: "base" as const,
    apps: caps.platforms.map((row) => ({
      id: row.platform,
      currencies: [...row.currencies],
      hint: row.payeeHint,
    })),
  };
});

export async function quotePerson(input: { platform: string; currency: string; usd: number }) {
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd >= 1) || usd > 1000) throw new Error("A payout is $1 to $1,000.");
  try {
    const quote = await peer().sell.estimate(
      { amount: usdc(usd), currency: input.currency as never, platform: input.platform },
      { includeEta: false },
    );
    return {
      currency: quote.currency,
      rate: quote.rate,
      receive: quote.receiveAmount,
      stale: Boolean(quote.stale),
      signs: "base" as const,
    };
  } catch (error) {
    fail(error);
  }
}

export async function planPerson(input: { platform: string; currency: string; usd: number; payee: string }) {
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd >= 1) || usd > 1000) throw new Error("A payout is $1 to $1,000.");
  try {
    const plan = await peer().sell.prepare({
      amount: usdc(usd),
      receive: { platform: input.platform, currency: input.currency as never, payee: input.payee.trim() },
    });
    return {
      signs: "base" as const,
      steps: plan.steps.map((step) => ({ kind: step.kind, description: step.description })),
      txs: plan.txs.map((tx) => ({
        to: tx.to,
        data: tx.data,
        value: (tx.value ?? 0n).toString(),
        chainId: tx.chainId,
      })),
    };
  } catch (error) {
    fail(error);
  }
}

export const personQuote = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ platform: z.string().min(2).max(24), currency: z.string().min(3).max(6), usd: z.number() }).parse(input),
  )
  .handler(async ({ data }) => quotePerson(data));

export const personPlan = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        platform: z.string().min(2).max(24),
        currency: z.string().min(3).max(6),
        usd: z.number(),
        payee: z.string().min(2).max(80),
      })
      .parse(input),
  )
  .handler(async ({ data }) => planPerson(data));

