/** Grok access sits on the signed-in account. A card or USDC pays Senda, then the account opens. */

import { PublicKey } from "@solana/web3.js";
import { SENDA_SOL, SENDA_USDC } from "@/lib/senda-receive";
import { solCovers } from "@/lib/sol-cover";
import { holdOpen, holdRefund, holdSpend } from "@/lib/user-hold.server";
import { writeBook } from "@/lib/money/book.server";
import { settleOnStack, spendOnStack } from "@/lib/stack-rule.server";
import { stripeClient } from "@/lib/money/stripe.server";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

async function sql() {
  const { getSql } = await import("@/lib/db");
  return getSql();
}

export type GrokReceipt = {
  id: string;
  rail: string;
  payer: string;
  destination: string;
  receivedCents: number;
};

export async function readGrok(userId: string): Promise<{ boughtCents: number; spentCents: number; receipts: GrokReceipt[] }> {
  const db = await sql();
  const rows = await db<{ bought_cents: number; spent_cents: number }>`
    select bought_cents, spent_cents from grok_access where user_id = ${userId}
  `;
  const paid = await db<{ id: string; rail: string | null; payer: string | null; destination: string | null; received_cents: number | null; cents: number; kind: string }>`
    select id, rail, payer, destination, received_cents, cents, kind
    from grok_payment
    where user_id = ${userId}
    order by at desc
    limit 12
  `;
  const row = rows[0];
  return {
    boughtCents: Number(row?.bought_cents) || 0,
    spentCents: Number(row?.spent_cents) || 0,
    receipts: paid.map((item) => ({
      id: item.id,
      rail: item.rail || item.kind,
      payer: item.payer || "",
      destination: item.destination || "",
      receivedCents: Number(item.received_cents ?? item.cents) || 0,
    })),
  };
}

async function addPaid(
  userId: string,
  id: string,
  cents: number,
  rail: "usdc" | "sol" | "card",
  payer: string,
  destination: string,
): Promise<{ applied: boolean; leftCents: number; receivedCents: number; destination: string }> {
  const ruled = await settleOnStack({
    id,
    door: rail === "card" ? "grok-card" : rail === "sol" ? "grok-sol" : "grok-usdc",
    cents,
    confirmed: true,
    seen: false,
  });
  if (!ruled.ok || !ruled.applied) throw new Error("That payment is not opened.");
  const db = await sql();
  const inserted = await db<{ id: string }>`
    insert into grok_payment (id, user_id, cents, kind, rail, payer, destination, received_cents)
    values (${id}, ${userId}, ${cents}, ${rail}, ${rail}, ${payer}, ${destination}, ${cents})
    on conflict (id) do nothing
    returning id
  `;
  if (!inserted.length) {
    const row = await readGrok(userId);
    return { applied: false, leftCents: Math.max(0, row.boughtCents - row.spentCents), receivedCents: cents, destination };
  }
  await db`
    insert into grok_access (user_id, bought_cents) values (${userId}, ${cents})
    on conflict (user_id) do update set bought_cents = grok_access.bought_cents + ${cents}
  `;
  await writeBook({
    id,
    door: rail === "card" ? "grok-card" : rail === "sol" ? "grok-sol" : "grok-usdc",
    userId,
    payer,
    destination,
    cents,
    opens: "The same amount of Grok on that account",
  });
  await holdOpen({ userId, product: "grok", id, cents, rail, payer, destination });
  const row = await readGrok(userId);
  return { applied: true, leftCents: Math.max(0, row.boughtCents - row.spentCents), receivedCents: cents, destination };
}

export async function takeGrok(userId: string, cents: number): Promise<{ ok: true } | { ok: false; why: string }> {
  if (!(cents > 0)) return { ok: true };
  const held = await readGrok(userId);
  const ruled = await spendOnStack(held.boughtCents - held.spentCents, cents);
  if (!ruled.ok) return { ok: false, why: "Pay with a card or USDC to open Grok." };
  const db = await sql();
  const rows = await db<{ user_id: string }>`
    update grok_access set spent_cents = spent_cents + ${cents}
    where user_id = ${userId} and bought_cents - spent_cents >= ${cents}
    returning user_id
  `;
  if (rows.length) {
    await holdSpend(userId, "grok", cents);
    return { ok: true };
  }
  return { ok: false, why: "Pay with a card or USDC to open Grok." };
}

export async function refundGrok(userId: string, cents: number): Promise<void> {
  if (!(cents > 0)) return;
  const db = await sql();
  await db`
    update grok_access set spent_cents = greatest(0, spent_cents - ${cents})
    where user_id = ${userId}
  `;
  await holdRefund(userId, "grok", cents);
}

function rawOf(rows: Array<{ mint?: string; owner?: string; uiTokenAmount?: { amount?: string } }>, owner: string): bigint {
  const row = rows.find((item) => item.mint === USDC && item.owner === owner);
  try {
    return BigInt(row?.uiTokenAmount?.amount || "0");
  } catch {
    return 0n;
  }
}

async function paidOnChain(signature: string, payer: string): Promise<number> {
  const payerKey = new PublicKey(payer).toBase58();
  let tx: {
    meta?: {
      err?: unknown;
      preTokenBalances?: Array<{ mint?: string; owner?: string; uiTokenAmount?: { amount?: string } }>;
      postTokenBalances?: Array<{ mint?: string; owner?: string; uiTokenAmount?: { amount?: string } }>;
    };
  } | null = null;
  for (let i = 0; i < 8; i += 1) {
    const res = await fetch("https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2, commitment: "confirmed" }],
      }),
    });
    const body = (await res.json()) as { result?: typeof tx };
    if (body.result) {
      tx = body.result;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  if (!tx || tx.meta?.err) throw new Error("That payment is not confirmed on mainnet.");
  const pre = tx.meta?.preTokenBalances ?? [];
  const post = tx.meta?.postTokenBalances ?? [];
  const gained = rawOf(post, SENDA_USDC) - rawOf(pre, SENDA_USDC);
  const spent = rawOf(pre, payerKey) - rawOf(post, payerKey);
  if (gained < 1_000_000n) throw new Error("Senda did not receive the USDC.");
  if (spent < gained) throw new Error("That wallet did not pay the USDC.");
  return Number(gained) / 1_000_000;
}

const SOL_MINT = "So11111111111111111111111111111111111111112";

async function solPrice(): Promise<number> {
  const res = await fetch(`https://lite-api.jup.ag/price/v3?ids=${SOL_MINT}`, {
    headers: { accept: "application/json", "user-agent": "Senda/1.0" },
  });
  if (!res.ok) return 0;
  const body = (await res.json()) as Record<string, { usdPrice?: number }>;
  return Number(body[SOL_MINT]?.usdPrice) || 0;
}

function keyAt(key: unknown): string {
  if (typeof key === "string") return key;
  if (key && typeof key === "object" && "pubkey" in key) return String((key as { pubkey: unknown }).pubkey);
  return "";
}

async function paidSol(signature: string, payer: string, usd: number): Promise<void> {
  const payerKey = new PublicKey(payer).toBase58();
  let tx: {
    transaction?: { message?: { accountKeys?: unknown[] } };
    meta?: { err?: unknown; preBalances?: number[]; postBalances?: number[] };
  } | null = null;
  for (let i = 0; i < 8; i += 1) {
    const res = await fetch("https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2, commitment: "confirmed" }],
      }),
    });
    const body = (await res.json()) as { result?: typeof tx };
    if (body.result) {
      tx = body.result;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  if (!tx || tx.meta?.err) throw new Error("That payment is not confirmed on mainnet.");
  const keys = (tx.transaction?.message?.accountKeys ?? []).map(keyAt);
  const house = keys.indexOf(SENDA_SOL);
  const who = keys.indexOf(payerKey);
  if (house < 0 || who < 0) throw new Error("Senda did not receive the SOL.");
  const pre = tx.meta?.preBalances ?? [];
  const post = tx.meta?.postBalances ?? [];
  const gained = BigInt(post[house] ?? 0) - BigInt(pre[house] ?? 0);
  const spent = BigInt(pre[who] ?? 0) - BigInt(post[who] ?? 0);
  if (spent < gained) throw new Error("That wallet did not pay the SOL.");
  const price = await solPrice();
  if (!solCovers(gained, price, usd)) throw new Error("Senda did not receive enough SOL.");
}

export async function quoteSolPrice(): Promise<{ usd: number }> {
  const usd = await solPrice();
  if (!(usd > 0)) throw new Error("SOL price did not load. Pay with USDC.");
  return { usd };
}

export async function grantUsdcPaid(userId: string, signature: string, wallet: string) {
  const usd = await paidOnChain(signature, wallet);
  const cents = Math.round(usd * 100);
  if (cents < 100 || cents > 50_000_00) throw new Error("That payment is outside $1 to $500.");
  return addPaid(userId, signature, cents, "usdc", wallet, SENDA_USDC);
}

export async function grantSolPaid(userId: string, signature: string, wallet: string, usd: number) {
  await paidSol(signature, wallet, usd);
  const cents = Math.round(usd * 100);
  return addPaid(userId, signature, cents, "sol", wallet, SENDA_SOL);
}

export async function grantCardPaid(userId: string, sessionId: string) {
  const stripe = stripeClient();
  if (!stripe) throw new Error("The card door is not plugged in. USDC does not use it.");
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid" || session.metadata?.desk !== "model") {
    throw new Error("Stripe has not paid that session.");
  }
  const cents = Math.round(Number(session.amount_total || 0));
  if (cents < 100) throw new Error("That charge is empty.");
  const payer = session.customer_details?.email || session.customer_details?.name || "card";
  return addPaid(userId, sessionId, cents, "card", payer, "stripe");
}
