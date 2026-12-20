/** Transactions a wallet can sign. Senda builds them and can broadcast a signed one. Senda never holds the key. */

import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { usdcTransferIx } from "@/lib/bear-plan";
import { venueSwapBody } from "@/lib/senda-router";
import { askNode } from "@/lib/solana-nodes";

const USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const USDT = new PublicKey("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB");
const KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type Leg = { to: string; amount: number };

function payerOf(from: string): PublicKey {
  if (!KEY.test(from)) throw new Error("Pass the signer.");
  return new PublicKey(from);
}

async function blockhash(): Promise<string> {
  const hash = await askNode("getLatestBlockhash", [{ commitment: "confirmed" }]);
  const value = (hash.result as { value?: { blockhash?: string } } | null)?.value?.blockhash || "";
  if (!value) throw new Error("No blockhash.");
  return value;
}

function pack(from: PublicKey, hash: string, legs: Leg[], asset: "USDC" | "USDT" | "SOL") {
  const tx = new Transaction();
  tx.feePayer = from;
  tx.recentBlockhash = hash;
  const mint = asset === "USDT" ? USDT : USDC;
  const source = asset === "SOL" ? null : getAssociatedTokenAddressSync(mint, from);
  for (const leg of legs) {
    const destOwner = new PublicKey(leg.to);
    if (asset === "SOL") {
      tx.add(SystemProgram.transfer({ fromPubkey: from, toPubkey: destOwner, lamports: Math.round(leg.amount * 1e9) }));
      continue;
    }
    const dest = getAssociatedTokenAddressSync(mint, destOwner);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(from, dest, destOwner, mint));
    tx.add(usdcTransferIx(source as PublicKey, dest, from, BigInt(Math.round(leg.amount * 1_000_000))));
  }
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}

async function simulate(unsigned: string) {
  try {
    const row = await askNode("simulateTransaction", [unsigned, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true }]);
    const value = (row.result as { value?: { err?: unknown; unitsConsumed?: number } } | null)?.value;
    return { ok: !value?.err, err: value?.err || null, units: Number(value?.unitsConsumed) || 0 };
  } catch (error) {
    return { ok: false, err: error instanceof Error ? error.message : "Simulation did not run.", units: 0 };
  }
}

export function parseLegs(raw: string): Leg[] {
  return raw.split(",").map((part) => {
    const [to, amount] = part.split(":");
    return { to: (to || "").trim(), amount: Number(amount) };
  }).filter((leg) => KEY.test(leg.to) && leg.amount > 0);
}

export async function buildBatch(from: string, legs: Leg[], asset: "USDC" | "USDT" | "SOL" = "USDC") {
  const payer = payerOf(from);
  if (!legs.length || legs.length > 20) throw new Error("Pass 1 to 20 recipients.");
  const hash = await blockhash();
  const size = asset === "SOL" ? 8 : 5;
  const transactions = [];
  for (let i = 0; i < legs.length; i += size) {
    const slice = legs.slice(i, i + size);
    const unsigned = pack(payer, hash, slice, asset);
    transactions.push({ unsigned, legs: slice, simulation: await simulate(unsigned) });
  }
  return {
    from,
    asset,
    legs,
    count: transactions.length,
    unsigned: transactions[0]?.unsigned || "",
    transactions,
    signs: "payer",
    note: "Not signed. Not sent. The payer signs each transaction.",
  };
}

export async function buildTransfer(from: string, to: string, amount: number, asset: "USDC" | "USDT" | "SOL") {
  return buildBatch(from, [{ to, amount }], asset);
}

export async function buildSwap(taker: string, inputMint: string, outputMint: string, amountRaw: string) {
  if (!KEY.test(taker) || !KEY.test(inputMint) || !KEY.test(outputMint)) throw new Error("Pass the signer and both mints.");
  if (!(Number(amountRaw) > 0)) throw new Error("Pass an amount.");
  const quoteRes = await fetch(
    `https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountRaw}&slippageBps=50`,
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12_000) },
  );
  const quote = (await quoteRes.json()) as { outAmount?: string; priceImpactPct?: string; error?: string };
  if (!quote.outAmount) throw new Error(quote.error || (quoteRes.status === 429 ? "retry" : "Jupiter did not quote."));
  const urls = ["https://lite-api.jup.ag/swap/v1/swap", "https://api.jup.ag/swap/v1/swap", "https://public.jupiterapi.com/swap"];
  let last = "Jupiter did not build a transaction.";
  for (const url of urls) {
    const swapRes = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(venueSwapBody(quote, taker)),
      signal: AbortSignal.timeout(12_000),
    });
    const swap = (await swapRes.json().catch(() => ({}))) as { swapTransaction?: string; error?: string; message?: string };
    if (swap.swapTransaction) {
      return {
        taker,
        inputMint,
        outputMint,
        inAmount: amountRaw,
        outAmount: quote.outAmount,
        impact: Number(quote.priceImpactPct) || 0,
        unsigned: swap.swapTransaction,
        signs: "taker",
        note: "Not signed. Not sent. The taker signs this swap.",
      };
    }
    if (swapRes.status === 429) last = "retry";
    else if (swap.error || swap.message) last = swap.error || swap.message || last;
  }
  throw new Error(last);
}

export async function submitSigned(signed: string) {
  const raw = signed.trim();
  if (raw.length < 80) throw new Error("Pass the signed transaction.");
  const row = await askNode("sendTransaction", [raw, { encoding: "base64", skipPreflight: false, maxRetries: 2 }]);
  const signature = typeof row.result === "string" ? row.result : "";
  if (!signature) throw new Error("The chain did not accept it.");
  return { signature, signs: false, note: "Accepted by the cluster. Not finalized yet." };
}

export function payAction(origin: string, to: string, amount: string, asset: string) {
  const ready = KEY.test(to) && Number(amount) > 0;
  const href = `${origin}/api/actions/pay?to=${encodeURIComponent(to || "")}&amount=${encodeURIComponent(amount || "")}&asset=${encodeURIComponent(asset || "USDC")}`;
  return {
    type: "action",
    icon: `${origin}/images/orbit.jpg`,
    title: ready ? `Pay ${amount} ${asset || "USDC"}` : "Pay with Senda",
    description: ready ? `Send ${amount} ${asset || "USDC"} to ${to.slice(0, 4)}…${to.slice(-4)}. You sign. Senda does not.` : "A USDC, USDT, or SOL payment. You sign it in your wallet.",
    label: "Pay",
    links: {
      actions: [
        {
          label: ready ? `Pay ${amount}` : "Pay",
          href,
          parameters: ready ? [] : [
            { name: "amount", label: "Amount", required: true },
            { name: "to", label: "Recipient", required: true },
            { name: "asset", label: "USDC, USDT, or SOL", required: false },
          ],
        },
      ],
    },
  };
}
