/** Stripe USDC payout. 1 USDC is 1_000_000 minor units. The secret and the financial account stay on the server. */

import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { usdcValue } from "@/lib/usdc-minor";

const VERSION = "2026-02-25.preview";

function secret(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() || "";
}

function account(): string {
  return process.env.STRIPE_FINANCIAL_ACCOUNT?.trim() || "";
}

async function post(path: string, json: unknown): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; error: string }> {
  const key = secret();
  if (!key) return { ok: false, error: "Stripe is not configured. STRIPE_SECRET_KEY is missing. Nothing was paid." };
  const res = await fetch(`https://api.stripe.com${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Stripe-Version": VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(json),
    signal: AbortSignal.timeout(20000),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string }; message?: string };
  if (!res.ok) return { ok: false, error: body.error?.message || body.message || `Stripe ${res.status}` };
  return { ok: true, body: body as Record<string, unknown> };
}

export const stripeWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(64) }).parse(input))
  .handler(async ({ data }) => {
    let address = "";
    try {
      address = new PublicKey(data.address).toBase58();
    } catch {
      return { ok: false as const, error: "That is not a Solana address." };
    }
    const made = await post("/v2/money_management/outbound_setup_intents", {
      payout_method_data: { type: "crypto_wallet", crypto_wallet: { address, network: "solana" } },
    });
    if (!made.ok) return { ok: false as const, error: made.error };
    const id = String(made.body.id || made.body.payout_method || "");
    return { ok: true as const, id, address };
  });

export const stripeUsdc = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ payoutMethod: z.string().min(4).max(80), usd: z.number() }).parse(input))
  .handler(async ({ data }) => {
    const fa = account();
    if (!fa.startsWith("fa_")) return { ok: false as const, error: "STRIPE_FINANCIAL_ACCOUNT is missing. The wallet can be saved. The USDC cannot leave." };
    let value = 0;
    try {
      value = usdcValue(data.usd);
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "Bad amount." };
    }
    const sent = await post("/v2/money_management/outbound_transfers", {
      from: { financial_account: fa, currency: "usdc" },
      to: { payout_method: data.payoutMethod, currency: "usdc" },
      amount: { value, currency: "usdc" },
    });
    if (!sent.ok) return { ok: false as const, error: sent.error };
    return { ok: true as const, id: String(sent.body.id || ""), status: String(sent.body.status || "") };
  });
