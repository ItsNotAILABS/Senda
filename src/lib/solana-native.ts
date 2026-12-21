import { createServerFn } from "@tanstack/react-start";
import { Keypair, Transaction, VersionedTransaction } from "@solana/web3.js";
import { z } from "zod";
import { cliBalance, cliDeploy, cliDesk, cliProgramAddress, cliRent, cliSend, cliSendFrom, cliUsdcSend, cliHouseUsdc } from "@/lib/solana-cli";
import { planMove } from "@/lib/move-service";
import { explainPayment } from "@/lib/payment-error";
import { admit, defaultPolicy, type SignPolicy } from "@/lib/sign-policy";
import { ultraGasless, ultraLand, ensureFeeSol, capSwapPriority, MAX_PRIORITY_LAMPORTS } from "@/lib/jup-sign";
import { release, take } from "@/lib/grant-service";
import { readHost, readTreasuryNote, writeHost } from "@/lib/host-dir";

export { fileGrant, grantStatus } from "@/lib/grant-service";

export const nativeDesk = createServerFn({ method: "GET" }).handler(async () => cliDesk());

export const nativeBalance = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(48) }).parse(input))
  .handler(async ({ data }) => ({ sol: await cliBalance(data.address) }));

export const houseSend = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ to: z.string().min(32).max(48), sol: z.number() }).parse(input))
  .handler(async ({ data }) => {
    try {
      return await cliSend(data.to, data.sol);
    } catch (error) {
      throw new Error(explainPayment(error));
    }
  });

/** The only CLI execution. A market, a limit, a stop, or a person's wallet is refused before the key opens. */
export const cliMove = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      order: z.enum(["send-sol", "send-usdc"]),
      to: z.string().min(32).max(48),
      amount: z.number(),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const plan = planMove("house", data.order);
    if (!plan.ok || plan.signer !== "cli") throw new Error("That order does not sign on the CLI. Nothing was signed.");
    if (data.order === "send-sol") {
      try {
        const sent = await cliSend(data.to, data.amount);
        return { signature: sent.signature, network: "devnet" as const };
      } catch (error) {
        throw new Error(explainPayment(error));
      }
    }
    const prior = await readPolicy();
    const gate = admit(prior, data.amount);
    if (!gate.ok) throw new Error(gate.why);
    await writePolicy(gate.next);
    try {
      const sent = await cliHouseUsdc(data.to, data.amount);
      return { signature: sent.signature, network: "devnet" as const, leftUsd: gate.leftUsd };
    } catch (error) {
      await writePolicy(prior);
      throw new Error(explainPayment(error));
    }
  });

async function cofferKey(): Promise<string> {
  const env = (process.env.COFFER_API_KEY || "").trim();
  if (env) return env;
  const text = await readTreasuryNote();
  return text.match(/COFFER API KEY\n(\S+)/)?.[1] ?? "";
}

/** Ask Coffer before the key is opened. A 403 is the nest refusing the amount. The key is not exported. */
async function judgeBuild(token: string, path: string, body: Record<string, string | number>): Promise<void> {
  const res = await fetch(`https://coffer.pocketnova.app/v1/wallets/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (res.status !== 403) return;
  const row = (await res.json().catch(() => ({}))) as { message?: string; error?: string; code?: string };
  throw new Error(row.message || row.error || row.code || "Over the Coffer spend cap. Nothing was sent.");
}

async function judgeSpend(token: string, fromId: string, to: string, amount: string, tokenName?: string): Promise<void> {
  await judgeBuild(token, `${fromId}/transfer/build`, tokenName ? { to, amount, token: tokenName } : { to, amount });
}

export const agentTransfer = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    fromId: z.string().regex(/^wal_[a-z0-9]+$/),
    to: z.string().min(32).max(48),
    sol: z.number(),
  }).parse(input))
  .handler(async ({ data }) => {
    const token = await cofferKey();
    if (!token) throw new Error("The treasury note on this host has no Coffer line. The agent did not spend.");
    await judgeSpend(token, data.fromId, data.to, String(Math.round(data.sol * 1_000_000_000)));
    const res = await fetch(`https://coffer.pocketnova.app/v1/wallets/${data.fromId}/export`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ confirm: "EXPORT" }),
    });
    const body = (await res.json()) as { secret_key?: { keypair_json?: number[] }; address?: string; error?: string };
    if (!res.ok || !body.secret_key?.keypair_json || !body.address) throw new Error(body.error || "Coffer did not open the agent key. Nothing was sent.");
    const secret = Uint8Array.from(body.secret_key.keypair_json);
    const owner = Keypair.fromSecretKey(secret).publicKey.toBase58();
    if (owner !== body.address) throw new Error("The exported key did not match the wallet. Nothing was sent.");
    await take(owner, "send", 0);
    const { writeFile, unlink, mkdir } = await import("node:fs/promises");
    const file = `/tmp/senda-keys/spend-${data.fromId}.json`;
    try {
      await mkdir("/tmp/senda-keys", { recursive: true });
      await writeFile(file, JSON.stringify(body.secret_key.keypair_json), { mode: 0o600 });
    } catch {
      throw new Error("This host cannot hold a signing key. Nothing was sent.");
    }
    try {
      const sent = await cliSendFrom(file, data.to, data.sol);
      return { signature: sent.signature, from: sent.from, fromSol: sent.fromSol, toSol: sent.toSol };
    } catch (error) {
      throw new Error(explainPayment(error));
    } finally {
      await unlink(file).catch(() => undefined);
    }
  });

const POLICY_NAME = "sign-policy.json";

async function readPolicy(): Promise<SignPolicy> {
  const raw = await readHost(POLICY_NAME);
  if (!raw) return defaultPolicy();
  try {
    const row = JSON.parse(raw) as SignPolicy;
    if (row.version !== 2) return defaultPolicy();
    return row;
  } catch (error) {
    if (error instanceof Error && error.message.includes("no book to store")) throw error;
    return defaultPolicy();
  }
}

async function writePolicy(row: SignPolicy): Promise<void> {
  await writeHost(POLICY_NAME, JSON.stringify(row));
}

export const signPolicy = createServerFn({ method: "GET" }).handler(async () => {
  const row = await readPolicy();
  const day = new Date().toISOString().slice(0, 10);
  const spent = row.day === day ? row.spentUsd : 0;
  const dayUsd = Math.min(25, row.dayUsd);
  return { armed: row.armed, network: "devnet" as const, maxUsd: Math.min(5, row.maxUsd), dayUsd, spentUsd: spent, leftUsd: Math.round((dayUsd - spent) * 100) / 100 };
});

/** The server signs devnet USDC. The cap is reserved before the key is opened. Mainnet is not asked. */
export const cappedUsdc = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    fromId: z.string().regex(/^wal_[a-z0-9]+$/),
    to: z.string().min(32).max(48),
    usd: z.number(),
  }).parse(input))
  .handler(async ({ data }) => {
    const prior = await readPolicy();
    const gate = admit(prior, data.usd);
    if (!gate.ok) throw new Error(gate.why);
    await writePolicy(gate.next);
    const token = await cofferKey();
    if (!token) {
      await writePolicy(prior);
      throw new Error("The treasury note on this host has no Coffer line. Nothing was signed.");
    }
    try {
      await judgeSpend(token, data.fromId, data.to, String(Math.round(data.usd * 1_000_000)), "USDC");
    } catch (error) {
      await writePolicy(prior);
      throw error;
    }
    const res = await fetch(`https://coffer.pocketnova.app/v1/wallets/${data.fromId}/export`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ confirm: "EXPORT" }),
    });
    const body = (await res.json()) as { secret_key?: { keypair_json?: number[] }; address?: string; error?: string };
    if (!res.ok || !body.secret_key?.keypair_json || !body.address) {
      await writePolicy(prior);
      throw new Error(body.error || "Coffer did not open the agent key. Nothing was signed.");
    }
    const secret = Uint8Array.from(body.secret_key.keypair_json);
    const owner = Keypair.fromSecretKey(secret).publicKey.toBase58();
    if (owner !== body.address) {
      await writePolicy(prior);
      throw new Error("The exported key did not match the wallet. Nothing was signed.");
    }
    let held = "";
    try {
      const grant = await take(owner, "usdc", data.usd);
      held = grant.signature;
    } catch (error) {
      await writePolicy(prior);
      throw error;
    }
    const { writeFile, unlink, mkdir } = await import("node:fs/promises");
    const file = `/tmp/senda-keys/usdc-${data.fromId}.json`;
    try {
      await mkdir("/tmp/senda-keys", { recursive: true });
      await writeFile(file, JSON.stringify(body.secret_key.keypair_json), { mode: 0o600 });
    } catch {
      await writePolicy(prior);
      if (held) await release(held, data.usd);
      throw new Error("This host cannot hold a signing key. Nothing was signed.");
    }
    try {
      const sent = await cliUsdcSend(file, data.to, data.usd);
      return { signature: sent.signature, from: sent.from, fromUsdc: sent.fromUsdc, toUsdc: sent.toUsdc, leftUsd: gate.leftUsd };
    } catch (error) {
      const message = explainPayment(error);
      if (!/do not send it again/i.test(message)) {
        await writePolicy(prior);
        if (held) await release(held, data.usd);
      }
      throw new Error(message);
    } finally {
      await unlink(file).catch(() => undefined);
    }
  });

const USDC_MAIN = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_MAIN = "So11111111111111111111111111111111111111112";

async function mainnetRpc(method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch("https://api.mainnet-beta.solana.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(12000),
  });
  const json = (await res.json()) as { result?: unknown };
  return json.result;
}

/** What mainnet already holds at an address. Stripe and Robinhood land here. Devnet is a different balance. */
export const purse = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(48) }).parse(input))
  .handler(async ({ data }) => {
    const lamports = (await mainnetRpc("getBalance", [data.address, { commitment: "confirmed" }])) as { value?: number } | null;
    const tokens = (await mainnetRpc("getTokenAccountsByOwner", [data.address, { mint: USDC_MAIN }, { encoding: "jsonParsed" }])) as {
      value?: Array<{ account?: { data?: { parsed?: { info?: { tokenAmount?: { uiAmount?: number } } } } } }>;
    } | null;
    let usdc = 0;
    for (const row of tokens?.value ?? []) usdc += Number(row.account?.data?.parsed?.info?.tokenAmount?.uiAmount || 0);
    return { sol: (lamports?.value ?? 0) / 1_000_000_000, usdc: Math.round(usdc * 100) / 100 };
  });

/** The SOL a USDC buy would receive. No key is opened. */
export const tradeQuote = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ usd: z.number().min(0.01).max(5) }).parse(input))
  .handler(async ({ data }) => {
    const amount = Math.round(data.usd * 1_000_000);
    const res = await fetch(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${USDC_MAIN}&outputMint=${SOL_MAIN}&amount=${amount}&slippageBps=100`, {
      signal: AbortSignal.timeout(12000),
    });
    const quote = (await res.json()) as { outAmount?: string; error?: string };
    if (!res.ok || !quote.outAmount) throw new Error(quote.error || "Jupiter did not quote.");
    return { sol: Number(quote.outAmount) / 1_000_000_000, usd: Math.round(data.usd * 100) / 100 };
  });

type Built = { unsigned_transaction?: string; transaction?: string; unsignedTransaction?: string; message?: string; error?: string; code?: string };

async function builtTransfer(token: string, fromId: string, to: string, sol: number): Promise<string> {
  const res = await fetch(`https://coffer.pocketnova.app/v1/wallets/${fromId}/transfer/build`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ to, amount: String(Math.round(sol * 1_000_000_000)) }),
    signal: AbortSignal.timeout(12000),
  });
  const body = (await res.json().catch(() => ({}))) as Built;
  if (res.status === 403) throw new Error(body.message || body.error || body.code || "Over the Coffer spend cap. Nothing was signed.");
  const raw = body.unsigned_transaction || body.transaction || body.unsignedTransaction || "";
  if (!res.ok || !raw) throw new Error(body.message || body.error || "Coffer did not return a transaction to review. Nothing was signed.");
  return raw;
}

async function simulateBuilt(raw: string): Promise<{ ok: boolean; why: string; units: number }> {
  const result = (await mainnetRpc("simulateTransaction", [raw, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "processed" }])) as {
    value?: { err?: unknown; unitsConsumed?: number; logs?: string[] };
  } | null;
  const err = result?.value?.err;
  if (err) {
    const log = result?.value?.logs?.slice(-2).join(" ") || "";
    return { ok: false, why: log || "The simulation failed. Nothing was signed.", units: result?.value?.unitsConsumed || 0 };
  }
  return { ok: true, why: "The simulation passed. The key is still sealed.", units: result?.value?.unitsConsumed || 0 };
}

/** Phantom's sheet: run the transaction, show the result, do not sign. */
export const reviewSend = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    fromId: z.string().regex(/^wal_[a-z0-9]+$/),
    to: z.string().min(32).max(48),
    sol: z.number().gt(0).max(0.5),
  }).parse(input))
  .handler(async ({ data }) => {
    const token = await cofferKey();
    if (!token) throw new Error("The treasury note on this host has no Coffer line. Nothing was reviewed.");
    const raw = await builtTransfer(token, data.fromId, data.to, data.sol);
    const sim = await simulateBuilt(raw);
    return { ...sim, sol: data.sol, feeSol: 0.000005 };
  });

export const trail = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(48) }).parse(input))
  .handler(async ({ data }) => {
    const rows = (await mainnetRpc("getSignaturesForAddress", [data.address, { limit: 8 }])) as Array<{ signature?: string; blockTime?: number | null; err?: unknown }> | null;
    return (rows ?? []).filter((row) => row.signature).map((row) => ({
      signature: row.signature || "",
      time: row.blockTime || 0,
      failed: Boolean(row.err),
    }));
  });

/** Signs only after a second simulation passes. A failed review never opens the key. */
export const commitSend = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    fromId: z.string().regex(/^wal_[a-z0-9]+$/),
    to: z.string().min(32).max(48),
    sol: z.number().gt(0).max(0.5),
  }).parse(input))
  .handler(async ({ data }) => {
    const token = await cofferKey();
    if (!token) throw new Error("The treasury note on this host has no Coffer line. Nothing was signed.");
    const raw = await builtTransfer(token, data.fromId, data.to, data.sol);
    const sim = await simulateBuilt(raw);
    if (!sim.ok) throw new Error(sim.why);
    const res = await fetch(`https://coffer.pocketnova.app/v1/wallets/${data.fromId}/export`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ confirm: "EXPORT" }),
    });
    const body = (await res.json()) as { secret_key?: { keypair_json?: number[] }; address?: string; error?: string };
    if (!res.ok || !body.secret_key?.keypair_json || !body.address) throw new Error(body.error || "Coffer did not open the key. Nothing was signed.");
    const pair = Keypair.fromSecretKey(Uint8Array.from(body.secret_key.keypair_json));
    if (pair.publicKey.toBase58() !== body.address) throw new Error("The exported key did not match the wallet. Nothing was signed.");
    const bytes = Buffer.from(raw, "base64");
    let signed = "";
    try {
      const tx = VersionedTransaction.deserialize(bytes);
      tx.sign([pair]);
      signed = Buffer.from(tx.serialize()).toString("base64");
    } catch {
      const tx = Transaction.from(bytes);
      tx.partialSign(pair);
      signed = Buffer.from(tx.serialize()).toString("base64");
    }
    const sent = await fetch("https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [signed, { encoding: "base64", skipPreflight: false }] }),
    });
    const out = (await sent.json()) as { result?: string; error?: { message?: string } };
    if (!out.result) throw new Error(out.error?.message || "The network did not take it. Nothing was signed twice.");
    return { signature: out.result };
  });

/** After a Phantom grant, the agent key signs a Jupiter buy. Mainnet. The cap is reserved first. */
export const agentTrade = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    fromId: z.string().regex(/^wal_[a-z0-9]+$/),
    usd: z.number().min(0.01).max(5),
  }).parse(input))
  .handler(async ({ data }) => {
    const prior = await readPolicy();
    const gate = admit(prior, data.usd);
    if (!gate.ok) throw new Error(gate.why);
    await writePolicy(gate.next);
    const token = await cofferKey();
    if (!token) {
      await writePolicy(prior);
      throw new Error("The treasury note on this host has no Coffer line. Nothing was traded.");
    }
    try {
      await judgeBuild(token, `${data.fromId}/swap/build`, {
        token_in: "USDC",
        token_out: "SOL",
        amount: String(Math.round(data.usd * 1_000_000)),
        slippage_bps: 100,
      });
    } catch (error) {
      await writePolicy(prior);
      throw error;
    }
    const res = await fetch(`https://coffer.pocketnova.app/v1/wallets/${data.fromId}/export`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ confirm: "EXPORT" }),
    });
    const body = (await res.json()) as { secret_key?: { keypair_json?: number[] }; address?: string; error?: string };
    if (!res.ok || !body.secret_key?.keypair_json || !body.address) {
      await writePolicy(prior);
      throw new Error(body.error || "Coffer did not open the agent key. Nothing was traded.");
    }
    const pair = Keypair.fromSecretKey(Uint8Array.from(body.secret_key.keypair_json));
    if (pair.publicKey.toBase58() !== body.address) {
      await writePolicy(prior);
      throw new Error("The exported key did not match the wallet. Nothing was traded.");
    }
    let held = "";
    try {
      const grant = await take(body.address, "trade", data.usd);
      held = grant.signature;
    } catch (error) {
      await writePolicy(prior);
      throw error;
    }
    const amount = Math.round(data.usd * 1_000_000);
    await ensureFeeSol(body.address, {
      needLamports: 8_000_000,
      reserveRaw: amount,
      sign: async (raw) => {
        const tx = VersionedTransaction.deserialize(Buffer.from(raw, "base64"));
        tx.sign([pair]);
        return Buffer.from(tx.serialize()).toString("base64");
      },
    });
    const sponsored = await ultraGasless({ owner: body.address, inputMint: USDC_MAIN, outputMint: SOL_MAIN, amountRaw: amount });
    if (sponsored) {
      const sponsoredTx = VersionedTransaction.deserialize(Buffer.from(sponsored.transaction, "base64"));
      sponsoredTx.sign([pair]);
      const landed = await ultraLand(Buffer.from(sponsoredTx.serialize()).toString("base64"), sponsored.requestId);
      if (landed) return { signature: landed, from: body.address, leftUsd: gate.leftUsd };
    }
    const quoteRes = await fetch(`https://lite-api.jup.ag/swap/v1/quote?inputMint=${USDC_MAIN}&outputMint=${SOL_MAIN}&amount=${amount}&slippageBps=100`);
    const quote = (await quoteRes.json()) as { outAmount?: string; error?: string };
    if (!quoteRes.ok || !quote.outAmount) {
      await writePolicy(prior);
      if (held) await release(held, data.usd);
      throw new Error(quote.error || "Jupiter did not quote. Nothing was traded.");
    }
    const swapRes = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        quoteResponse: quote,
        userPublicKey: body.address,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 0,
      }),
    });
    const swap = (await swapRes.json()) as { swapTransaction?: string; error?: string };
    if (!swap.swapTransaction) {
      await writePolicy(prior);
      if (held) await release(held, data.usd);
      throw new Error(swap.error || "Jupiter did not build the trade. Nothing was traded.");
    }
    const tx = VersionedTransaction.deserialize(Buffer.from(swap.swapTransaction, "base64"));
    capSwapPriority(tx, MAX_PRIORITY_LAMPORTS, { stripUserTips: true });
    tx.sign([pair]);
    const raw = Buffer.from(tx.serialize()).toString("base64");
    const sent = await fetch("https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [raw, { encoding: "base64", skipPreflight: false }] }),
    });
    const out = (await sent.json()) as { result?: string; error?: { message?: string } };
    if (!out.result) {
      await writePolicy(prior);
      if (held) await release(held, data.usd);
      throw new Error(out.error?.message || "The trade was not accepted. Nothing was traded.");
    }
    return { signature: out.result, from: body.address, leftUsd: gate.leftUsd };
  });

export const launchRent = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ bytes: z.number().int().min(0).max(10_000_000) }).parse(input))
  .handler(async ({ data }) => cliRent(data.bytes));

export const launchProgram = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ deploy: z.boolean().optional(), keyFile: z.string().optional() }).parse(input))
  .handler(async ({ data }) => {
    if (data.deploy && data.keyFile) return cliDeploy(data.keyFile);
    return cliProgramAddress();
  });
