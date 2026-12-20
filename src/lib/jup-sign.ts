/** Senda's router asks Jupiter twice for the same pair. The capsule gate keeps a route. The faster kept quote is the one the wallet signs. Senda never holds the key. */

import { keepRoute } from "./capsule.ts";
import { impactFromRaw, relayQuote, USDC } from "@/lib/jup-exec";
import { deskFeeAccount, feeQuoteParam, feeSwapBody, noteSkippedFee, routeEarn, sendaFeeAta, tradeSpread } from "@/lib/desk-fee";
import { checkBook } from "@/lib/book-check";
import { readMintFlags } from "@/lib/mint-flags";
import { chainRpc, rpc, sendVersioned, signSerializedTx } from "@/lib/phantom";
import { fileFill } from "@/lib/trade-log";
import { spendCap } from "@/lib/spend-cap";
import { SENDA_SOL } from "@/lib/senda-receive";
import { priorityPlan } from "@/lib/priority-pick";
import { routeAfterJupiter } from "@/lib/sol-sign";
import { jupAuthHeaders } from "@/lib/jup-key";
import { raydiumSwap } from "@/lib/raydium";
import { routerRoute, routerToast, routeBand, venueSwapBody } from "@/lib/senda-router";
import { routePro } from "@/lib/route-pro";
import { refuseVaultAddress } from "@/lib/vault-park";
import { requireFunds } from "@/lib/passport";

let quoteMs = 0;

/** How long the last route took to come back, before the wallet opened. */
export function lastQuoteMs(): number {
  return quoteMs;
}

const QUOTE_URLS = [
  (qs: string) => `https://lite-api.jup.ag/swap/v1/quote?${qs}`,
  (qs: string) => `https://api.jup.ag/swap/v1/quote?${qs}`,
  (qs: string) => `https://public.jupiterapi.com/quote?${qs}`,
];
const SWAP_URLS = [
  "https://lite-api.jup.ag/swap/v1/swap",
  "https://api.jup.ag/swap/v1/swap",
  "https://public.jupiterapi.com/swap",
];

/** Priority stays under Phantom's ~0.00008 SOL chain cost. 40,000 lamports is the priority. With the 5,000 lamport base fee the confirm shows 0.000045 SOL. */
export const MAX_PRIORITY_LAMPORTS = 40_000;
const BASE_FEE_LAMPORTS = 5_000;
export const CHAIN_SOL_CAP = "0.000045";
const COMPUTE_BUDGET = "ComputeBudget111111111111111111111111111111";
const SYSTEM_PROGRAM = "11111111111111111111111111111111";
/** Jito tip accounts Jupiter sometimes pays on top of the compute price. Those were the unaccounted SOL. */
const JITO_TIPS = new Set([
  "96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5",
  "HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe",
  "Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY",
  "ADaUMid9yfUytqMBgopwjb2DTLSokTSzLRuR4HJqHg7R",
  "DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh",
  "ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt",
  "DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL",
  "3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT",
]);

type SwapTx = {
  message: {
    staticAccountKeys: { toBase58(): string }[];
    compiledInstructions: { programIdIndex: number; accountKeyIndexes?: number[]; data: Uint8Array }[];
    addressTableLookups?: { accountKey: { toBase58(): string }; writableIndexes: ArrayLike<number>; readonlyIndexes: ArrayLike<number> }[];
  };
  serialize?: () => Uint8Array;
};

let chainFeeSol = 0.000045;

/** Network plus priority on the last swap this page built, in SOL. Rent for a new token account is not included. */
export function lastChainFeeSol(): number {
  return chainFeeSol;
}

function readU64(data: Uint8Array, offset: number): number {
  let value = 0n;
  for (let b = 0; b < 8; b += 1) value |= BigInt(data[offset + b] ?? 0) << BigInt(8 * b);
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function writeU64(data: Uint8Array, offset: number, value: bigint) {
  let x = value;
  for (let b = 0; b < 8; b += 1) {
    data[offset + b] = Number(x & 255n);
    x >>= 8n;
  }
}

function isSystemTransfer(ix: { data: Uint8Array }): boolean {
  return ix.data.length >= 12 && ix.data[0] === 2 && ix.data[1] === 0 && ix.data[2] === 0 && ix.data[3] === 0;
}

/** Jupiter may write a compute price. Senda replaces it with the priority the user picked, whether theirs was higher or lower. */
export function capSwapPriority(tx: SwapTx, maxLamports = MAX_PRIORITY_LAMPORTS, opts?: { keys?: string[]; stripUserTips?: boolean }) {
  const keys = opts?.keys ?? tx.message.staticAccountKeys.map((key) => key.toBase58());
  let units = 200_000;
  for (const ix of tx.message.compiledInstructions) {
    if (keys[ix.programIdIndex] !== COMPUTE_BUDGET || ix.data.length < 5 || ix.data[0] !== 2) continue;
    units = ix.data[1] + ix.data[2] * 256 + ix.data[3] * 65536 + ix.data[4] * 16777216;
  }
  if (!(units > 0)) units = 200_000;
  const nextMicro = BigInt(Math.max(1, Math.floor((maxLamports * 1_000_000) / units)));
  for (const ix of tx.message.compiledInstructions) {
    if (keys[ix.programIdIndex] !== COMPUTE_BUDGET || ix.data[0] !== 3 || ix.data.length < 9) continue;
    const nowMicro = BigInt(readU64(ix.data, 1));
    if (nowMicro === nextMicro) continue;
    const next = new Uint8Array(9);
    next[0] = 3;
    writeU64(next, 1, nextMicro);
    ix.data = next;
  }
  for (const ix of tx.message.compiledInstructions) {
    if (keys[ix.programIdIndex] !== SYSTEM_PROGRAM || !isSystemTransfer(ix)) continue;
    if ((ix.accountKeyIndexes?.[0] ?? -1) !== 0) continue;
    const lamports = readU64(ix.data, 4);
    const dest = keys[ix.accountKeyIndexes?.[1] ?? -1] || "";
    const tip = JITO_TIPS.has(dest) || (opts?.stripUserTips === true && lamports > maxLamports && lamports <= 2_000_000);
    if (!tip || lamports === 0) continue;
    writeU64(ix.data, 4, 0n);
  }
}

function budgetedPriority(tx: SwapTx, keys: string[]): number {
  let units = 200_000;
  let micro = 0;
  let saw = false;
  for (const ix of tx.message.compiledInstructions) {
    if (keys[ix.programIdIndex] !== COMPUTE_BUDGET) continue;
    if (ix.data[0] === 2 && ix.data.length >= 5) {
      units = ix.data[1] + ix.data[2] * 256 + ix.data[3] * 65536 + ix.data[4] * 16777216;
    }
    if (ix.data[0] === 3 && ix.data.length >= 9) {
      micro = readU64(ix.data, 1);
      saw = true;
    }
  }
  if (!saw || !(units > 0)) return 0;
  return Math.floor((micro * units) / 1_000_000);
}

function remainingTip(tx: SwapTx, keys: string[], stripUserTips: boolean, maxLamports = MAX_PRIORITY_LAMPORTS): number {
  let total = 0;
  for (const ix of tx.message.compiledInstructions) {
    if (keys[ix.programIdIndex] !== SYSTEM_PROGRAM || !isSystemTransfer(ix)) continue;
    if ((ix.accountKeyIndexes?.[0] ?? -1) !== 0) continue;
    const lamports = readU64(ix.data, 4);
    const dest = keys[ix.accountKeyIndexes?.[1] ?? -1] || "";
    if (JITO_TIPS.has(dest) || (stripUserTips && lamports > maxLamports && lamports <= 2_000_000)) total += lamports;
  }
  return total;
}

async function messageKeys(tx: SwapTx): Promise<string[]> {
  const keys = tx.message.staticAccountKeys.map((key) => key.toBase58());
  const lookups = tx.message.addressTableLookups ?? [];
  const needs = tx.message.compiledInstructions.some((ix) => ix.programIdIndex >= keys.length || (ix.accountKeyIndexes ?? []).some((idx) => idx >= keys.length));
  if (!lookups.length || !needs) return keys;
  try {
    const { PublicKey } = await import("@solana/web3.js");
    const got = (await chainRpc("getMultipleAccounts", [lookups.map((row) => row.accountKey.toBase58()), { encoding: "base64" }])) as {
      value?: Array<{ data?: [string, string] | string } | null>;
    } | null;
    const rows = got?.value ?? [];
    const writable: string[] = [];
    const readonly: string[] = [];
    lookups.forEach((look, i) => {
      const data = rows[i]?.data;
      const b64 = Array.isArray(data) ? data[0] : typeof data === "string" ? data : "";
      if (!b64) return;
      const buf = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const addrs: string[] = [];
      for (let o = 56; o + 32 <= buf.length; o += 32) addrs.push(new PublicKey(buf.subarray(o, o + 32)).toBase58());
      for (const idx of Array.from(look.writableIndexes)) if (addrs[idx]) writable.push(addrs[idx]);
      for (const idx of Array.from(look.readonlyIndexes)) if (addrs[idx]) readonly.push(addrs[idx]);
    });
    return writable.length + readonly.length > 0 ? [...keys, ...writable, ...readonly] : keys;
  } catch {
    return keys;
  }
}

/** Senda writes the priority. If the venue left the compute-price instruction out, insert ours. A failure leaves the byte rewrite in place. */
async function ownPriority(tx: SwapTx, lamports: number): Promise<boolean> {
  try {
    const web3 = await import("@solana/web3.js");
    const lookups = await lookupAccounts(tx, web3.PublicKey, web3.AddressLookupTableAccount);
    const message = tx.message as import("@solana/web3.js").VersionedTransaction["message"];
    const decompiled = web3.TransactionMessage.decompile(message, { addressLookupTableAccounts: lookups });
    let units = 1_400_000;
    for (const ix of decompiled.instructions) {
      if (!ix.programId.equals(web3.ComputeBudgetProgram.programId) || ix.data[0] !== 2 || ix.data.length < 5) continue;
      units = ix.data[1] + ix.data[2] * 256 + ix.data[3] * 65536 + ix.data[4] * 16777216;
    }
    if (!(units > 0) || units > 1_400_000) units = 1_400_000;
    const micro = Math.max(1, Math.floor((lamports * 1_000_000) / units));
    const kept = decompiled.instructions.filter((ix) => {
      if (ix.programId.equals(web3.ComputeBudgetProgram.programId)) return false;
      if (!ix.programId.equals(web3.SystemProgram.programId) || !isSystemTransfer(ix)) return true;
      const dest = ix.keys[1]?.pubkey?.toBase58?.() || "";
      return !JITO_TIPS.has(dest);
    });
    decompiled.instructions = [
      web3.ComputeBudgetProgram.setComputeUnitLimit({ units }),
      web3.ComputeBudgetProgram.setComputeUnitPrice({ microLamports: micro }),
      ...kept,
    ];
    (tx as { message: unknown }).message = decompiled.compileToV0Message(lookups);
    return true;
  } catch {
    return false;
  }
}

/** Caps priority and any tip, then refuses to open the wallet if the chain cost is still above the button the user picked. */
async function guardSwap(tx: SwapTx & { serialize: () => Uint8Array }, inputMint?: string): Promise<string> {
  const plan = priorityPlan();
  let keys = await messageKeys(tx);
  const stripUserTips = Boolean(inputMint) && inputMint !== SOL;
  capSwapPriority(tx, plan.chain, { keys, stripUserTips });
  if (budgetedPriority(tx, keys) === 0 && plan.chain > 0 && (await ownPriority(tx, plan.chain))) {
    keys = await messageKeys(tx);
  }
  let tipped = 0;
  if (plan.senda > 0) {
    const dest = SENDA_SOL;
    if (dest && (await attachSolTip(tx, plan.senda, dest))) {
      tipped = plan.senda;
      keys = await messageKeys(tx);
      capSwapPriority(tx, plan.chain, { keys, stripUserTips });
    }
  }
  const priority = budgetedPriority(tx, keys);
  const tip = remainingTip(tx, keys, stripUserTips, plan.chain);
  if (priority > plan.chain || tip > 0) {
    throw new Error("Chain cost did not fit this route.");
  }
  chainFeeSol = (BASE_FEE_LAMPORTS + priority + tipped) / 1e9;
  return sendVersioned(tx);
}

async function attachSolTip(tx: SwapTx & { message: unknown }, lamports: number, dest: string): Promise<boolean> {
  try {
    const info = (await chainRpc("getAccountInfo", [dest, { encoding: "base64" }])) as { value?: { owner?: string } | null };
    if (!info?.value || info.value.owner !== SYSTEM_PROGRAM) return false;
    const web3 = await import("@solana/web3.js");
    const lookups = await lookupAccounts(tx, web3.PublicKey, web3.AddressLookupTableAccount);
    const message = tx.message as import("@solana/web3.js").VersionedTransaction["message"];
    const decompiled = web3.TransactionMessage.decompile(message, { addressLookupTableAccounts: lookups });
    decompiled.instructions.push(
      web3.SystemProgram.transfer({
        fromPubkey: decompiled.payerKey,
        toPubkey: new web3.PublicKey(dest),
        lamports,
      }),
    );
    (tx as { message: unknown }).message = decompiled.compileToV0Message(lookups);
    return true;
  } catch {
    return false;
  }
}

async function lookupAccounts(
  tx: SwapTx,
  PublicKey: typeof import("@solana/web3.js").PublicKey,
  AddressLookupTableAccount: typeof import("@solana/web3.js").AddressLookupTableAccount,
) {
  const lookups = tx.message.addressTableLookups ?? [];
  if (!lookups.length) return [];
  const got = (await chainRpc("getMultipleAccounts", [lookups.map((row) => row.accountKey.toBase58()), { encoding: "base64" }])) as {
    value?: Array<{ data?: [string, string] | string } | null>;
  } | null;
  const rows = got?.value ?? [];
  const out = [];
  for (let i = 0; i < lookups.length; i += 1) {
    const data = rows[i]?.data;
    const b64 = Array.isArray(data) ? data[0] : typeof data === "string" ? data : "";
    if (!b64) continue;
    const buf = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    out.push(
      new AddressLookupTableAccount({
        key: new PublicKey(lookups[i].accountKey.toBase58()),
        state: AddressLookupTableAccount.deserialize(buf),
      }),
    );
  }
  return out;
}

export const SOL = "So11111111111111111111111111111111111111112";
export const CASH = "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH";

/** Both sides are mints. One may be any coin the wallet holds. Jupiter still builds the route. */
export function assertPrestockRoute(inputMint: string, outputMint: string) {
  const ok = inputMint.length >= 32 && outputMint.length >= 32 && inputMint !== outputMint;
  if (!ok) throw new Error("That pair is not two different mints. The wallet was not asked to sign.");
}

export type RouteQuote = {
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  outUi: number;
  minUi: number;
  impact: number;
  route: string;
  quoteMs?: number;
  /** The Jupiter body this quote was checked against. The swap is built from this, not a second fetch. */
  raw?: RawQuote;
};

type RawQuote = {
  outAmount?: string;
  inAmount?: string;
  otherAmountThreshold?: string;
  priceImpactPct?: string;
  error?: string;
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
};

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function quoteRoute(input: {
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
  slippageBps?: number;
  onlyDirect?: boolean;
  maxImpact?: number;
  platformFeeBps?: number;
}): Promise<RouteQuote> {
  if (!(input.amountRaw > 0)) throw new Error("Enter an amount.");
  const slip = input.slippageBps ?? 50;
  const direct = input.onlyDirect ? "&onlyDirectRoutes=true" : "";
  const fee = feeQuoteParam(input.platformFeeBps ?? 0);
  const base = `inputMint=${input.inputMint}&outputMint=${input.outputMint}&amount=${Math.floor(input.amountRaw)}&slippageBps=${slip}${direct}${fee}`;
  let last = "Jupiter did not quote.";
  const finish = (quote: RawQuote) => {
    const impact = impactFromRaw(quote.priceImpactPct);
    if (input.maxImpact != null && Math.abs(impact) > input.maxImpact) {
      throw new Error(`Price impact is ${Math.abs(impact).toFixed(2)}%. Above the ${input.maxImpact}% cap.`);
    }
    const outUi = Number(quote.outAmount) / 10 ** input.outDecimals;
    const threshold = quote.otherAmountThreshold;
    const minRaw = threshold && /^[1-9]\d*$/.test(threshold) ? threshold : quote.outAmount;
    if (!minRaw || !/^[1-9]\d*$/.test(minRaw)) throw new Error("The quote has no floor. Nothing was sent.");
    const pools = (quote.routePlan ?? []).map((p) => p.swapInfo?.label).filter(Boolean).join(" → ");
    return {
      inAmount: quote.inAmount || String(Math.floor(input.amountRaw)),
      outAmount: quote.outAmount || "",
      otherAmountThreshold: String(minRaw),
      outUi,
      minUi: Number(minRaw) / 10 ** input.outDecimals,
      impact,
      route: pools ? `Jupiter · ${pools}` : "Jupiter",
      raw: quote,
    };
  };
  const pull = async (restrict: boolean): Promise<RouteQuote | null> => {
    const qs = `${base}${restrict ? "&restrictIntermediateTokens=true" : ""}`;
    const started = performance.now();
    let lane = "Jupiter did not quote.";
    for (const url of QUOTE_URLS) {
      try {
        const quoteUrl = url(qs);
        const res = await fetch(quoteUrl, { headers: { accept: "application/json", ...jupAuthHeaders(quoteUrl) } });
        const text = await res.text();
        let quote: RawQuote = {};
        try {
          quote = JSON.parse(text) as RawQuote;
        } catch {
          lane = res.status === 429 ? "Jupiter is busy. Wait a moment." : "Jupiter did not quote.";
          continue;
        }
        if (!res.ok || !quote.outAmount) {
          lane = res.status === 429 ? "Jupiter is busy. Wait a moment." : quote.error || `Jupiter quote ${res.status}`;
          continue;
        }
        const done = finish(quote);
        return { ...done, quoteMs: Math.round(performance.now() - started) };
      } catch (error) {
        if (error instanceof Error && /impact/i.test(error.message)) throw error;
        lane = error instanceof Error && error.message && !/failed to fetch/i.test(error.message) ? error.message : "Jupiter did not quote.";
      }
    }
    last = lane;
    return null;
  };
  try {
    const lanes = input.onlyDirect ? [pull(true)] : [pull(true), pull(false)];
    const rows = (await Promise.all(lanes)).filter((row): row is RouteQuote => Boolean(row));
    if (rows.length) {
      const bins = rows.map((row) => ({ out: Number(row.outAmount) || 0, impact: row.impact, ms: row.quoteMs ?? 0 }));
      const kept = keepRoute(bins);
      return rows[kept ? bins.indexOf(kept) : 0] ?? rows[0];
    }
  } catch (error) {
    if (error instanceof Error && /impact/i.test(error.message)) throw error;
    last = error instanceof Error ? error.message : last;
  }
  try {
    const relayed = await relayQuote({
      data: {
        inputMint: input.inputMint,
        outputMint: input.outputMint,
        amount: Math.floor(input.amountRaw),
        slippageBps: slip,
        onlyDirect: Boolean(input.onlyDirect),
        platformFeeBps: input.platformFeeBps,
      },
    });
    if (relayed.ok) {
      const quote = JSON.parse(relayed.quote) as RawQuote;
      if (quote.outAmount) return finish(quote);
    } else if (relayed.error) last = relayed.error;
  } catch {
    /* the browser attempt already recorded why */
  }
  throw new Error(last);
}

export type RoutePro = { aim?: "fast" | "price"; slippageBps?: number; maxImpact?: number; direct?: boolean };

/** Direct and routed, then the one that pays more or the one that came back first. */
export async function raceRoute(input: {
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
  pro?: RoutePro;
}): Promise<RouteQuote & { ms: number; direct: boolean; why: string; coherence: number; cosine: number; logDistance: number; resonance: number; plainOut: number }> {
  const asked = input.pro ?? { aim: "fast" as const, slippageBps: 50, maxImpact: 1 };
  const pro = {
    ...asked,
    slippageBps: Math.min(100, Math.max(1, asked.slippageBps ?? 50)),
    maxImpact: Math.min(1, asked.maxImpact && asked.maxImpact > 0 ? asked.maxImpact : 1),
  };
  const lanes = pro.direct ? [true] : [true, false];
  const t0 = performance.now();
  const settled = await Promise.all(
    lanes.map(async (direct) => {
      const started = performance.now();
      try {
        const quote = await quoteRoute({ ...input, slippageBps: pro.slippageBps, onlyDirect: direct, maxImpact: pro.maxImpact });
        return { quote, direct, ms: performance.now() - started };
      } catch (error) {
        return { error, direct, ms: performance.now() - started };
      }
    }),
  );
  const ok = settled.filter((row): row is { quote: RouteQuote; direct: boolean; ms: number } => "quote" in row && Boolean(row.quote));
  if (!ok.length) {
    const fail = settled.find((row) => "error" in row);
    throw fail && "error" in fail && fail.error instanceof Error ? fail.error : new Error("Jupiter did not quote.");
  }
  const best = Math.max(...ok.map((row) => Number(row.quote.outAmount)));
  const pool = pro.aim === "price" ? ok : ok.filter((row) => Number(row.quote.outAmount) >= best * (1 - 0.0003));
  const pick = pro.aim === "price" ? [...pool].sort((a, b) => Number(b.quote.outAmount) - Number(a.quote.outAmount))[0] : [...pool].sort((a, b) => a.ms - b.ms)[0];
  const ms = Math.max(1, Math.round(performance.now() - t0));
  const plainOut = Math.min(...ok.map((row) => Number(row.quote.outAmount)));
  const shape = pick.direct ? "direct" : pick.quote.route;
  const why = pro.aim === "price" ? `Best output · ${shape} · ${ms}ms to quote` : `Fast · ${shape} · within 0.03% of the best output · ${ms}ms to quote`;
  return { ...pick.quote, ms, direct: pick.direct, why, coherence: 1, cosine: 1, logDistance: 0, resonance: 1, plainOut };
}

/** The lane a swap will sign. Same race the desk and an agent both use. */
export async function decideRoute(input: {
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
  pro?: RoutePro;
}): Promise<{ onlyDirect: boolean; outUi: number; plainUi: number; impact: number; ms: number; why: string; feeBps: number; earn: string }> {
  const raced = await raceRoute(input);
  const plainUi = raced.plainOut / 10 ** input.outDecimals;
  const earned = routeEarn(raced.outUi, plainUi, Math.abs(raced.impact));
  return {
    onlyDirect: raced.direct,
    outUi: raced.outUi,
    plainUi,
    impact: Math.abs(raced.impact),
    ms: raced.ms,
    why: `${raced.why} · ${earned.why}`,
    feeBps: earned.bps,
    earn: earned.why,
  };
}

/** True when the output account is missing and the wallet cannot pay its rent. Unknown is not a block. */
async function ataBlocked(owner: string, mint: string, token2022: boolean): Promise<boolean> {
  try {
    const [{ PublicKey }, spl] = await Promise.all([import("@solana/web3.js"), import("@solana/spl-token")]);
    const program = token2022 ? spl.TOKEN_2022_PROGRAM_ID : spl.TOKEN_PROGRAM_ID;
    const ata = spl.getAssociatedTokenAddressSync(new PublicKey(mint), new PublicKey(owner), false, program);
    const info = (await rpc("getAccountInfo", [ata.toBase58(), { encoding: "base64" }])) as { value?: unknown } | null;
    if (info?.value) return false;
    const bal = (await rpc("getBalance", [owner])) as { value?: number } | number | null;
    const lamports = typeof bal === "number" ? bal : Number(bal?.value ?? 0);
    return !(lamports >= 2_039_280 + 5_000);
  } catch {
    return false;
  }
}

async function throughRaydium(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
  jupiterOut: string;
}): Promise<{ signature: string; outUi: number } | null> {
  try {
    const row = await raydiumSwap({
      data: { inputMint: input.inputMint, outputMint: input.outputMint, amount: input.amountRaw, owner: input.owner },
    });
    if (!row.ok || !row.transaction || !row.outAmount) return null;
    const jup = BigInt(input.jupiterOut || "0");
    const ray = BigInt(row.outAmount);
    if (jup > 0n && ray * 10000n <= jup * 10005n) return null;
    const bin = atob(row.transaction);
    const raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) raw[i] = bin.charCodeAt(i);
    const { VersionedTransaction } = await import("@solana/web3.js");
    const signature = await sendVersioned(VersionedTransaction.deserialize(raw));
    const outUi = Number(row.outAmount) / 10 ** input.outDecimals;
    return Number.isFinite(outUi) ? { signature, outUi } : null;
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (routeAfterJupiter(msg) === "stop") throw error;
    return null;
  }
}

async function throughDflow(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
}): Promise<{ signature: string; outUi: number } | null> {
  try {
    const { dflowExact } = await import("@/lib/dflow");
    const { bindDflowTx } = await import("@/lib/dflow-bind");
    const row = await dflowExact({
      data: { inputMint: input.inputMint, outputMint: input.outputMint, amount: input.amountRaw, owner: input.owner },
    });
    if (!row.ok || !row.transaction) return null;
    const tx = await bindDflowTx(
      {
        quote: row,
        transaction: row.transaction,
        owner: input.owner,
        inputMint: input.inputMint,
        outputMint: input.outputMint,
        amount: input.amountRaw,
        jupiterOut: "0",
      },
      chainRpc,
    );
    const signature = await guardSwap(tx, input.inputMint);
    const outUi = Number(row.outAmount) / 10 ** input.outDecimals;
    return Number.isFinite(outUi) ? { signature, outUi } : null;
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (routeAfterJupiter(msg) === "stop") throw error;
    return null;
  }
}

function swapTitle(input: { asSwap?: boolean; paidSymbol?: string; recvSymbol?: string; inputMint: string; outputMint: string; symbol?: string }): string | undefined {
  if (!input.asSwap) return undefined;
  const paid = input.paidSymbol || (input.inputMint === USDC ? "USDC" : input.inputMint === SOL ? "SOL" : "");
  const got = input.recvSymbol || (input.outputMint === USDC ? "USDC" : input.symbol || "");
  if (!paid || !got || paid === got) return undefined;
  return `${paid} → ${got}`;
}

/** Jupiter Ultra, asked on every swap. Used only when Jupiter returns a gasless transaction. Otherwise the existing route signs. */
export async function ultraGasless(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
}): Promise<{ transaction: string; requestId: string; outAmount: string } | null> {
  const q = new URLSearchParams({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: String(Math.round(input.amountRaw)),
    taker: input.owner,
  });
  const url = `https://api.jup.ag/ultra/v1/order?${q}`;
  const res = await fetch(url, { headers: { accept: "application/json", ...jupAuthHeaders(url) } }).catch(() => null);
  if (!res?.ok) return null;
  const order = (await res.json()) as { transaction?: string | null; requestId?: string; gasless?: boolean; outAmount?: string };
  if (!order.transaction || !order.requestId || order.gasless !== true) return null;
  return { transaction: order.transaction, requestId: order.requestId, outAmount: String(order.outAmount || "0") };
}

export async function ultraLand(signedTransaction: string, requestId: string): Promise<string | null> {
  const execUrl = "https://api.jup.ag/ultra/v1/execute";
  const exec = await fetch(execUrl, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...jupAuthHeaders(execUrl) },
    body: JSON.stringify({ signedTransaction, requestId }),
  }).catch(() => null);
  if (!exec?.ok) return null;
  const done = (await exec.json()) as { signature?: string; status?: string };
  if (!done.signature || (done.status && done.status !== "Success")) return null;
  return done.signature;
}

/** Meta-aggregator. No fee params, so JupiterZ is allowed to compete with Metis, DFlow, and OKX. */
export async function metaOrder(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
}): Promise<{ transaction: string; requestId: string; outAmount: string; router: string } | null> {
  const q = new URLSearchParams({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: String(Math.round(input.amountRaw)),
    taker: input.owner,
  });
  const url = `https://api.jup.ag/swap/v2/order?${q}`;
  const res = await fetch(url, { headers: { accept: "application/json", ...jupAuthHeaders(url) } }).catch(() => null);
  if (!res?.ok) return null;
  const order = (await res.json()) as { transaction?: string | null; requestId?: string; outAmount?: string; router?: string };
  if (!order.transaction || !order.requestId || !order.outAmount) return null;
  return { transaction: order.transaction, requestId: order.requestId, outAmount: String(order.outAmount), router: order.router || "" };
}

export async function metaLand(signedTransaction: string, requestId: string): Promise<string | null> {
  const execUrl = "https://api.jup.ag/swap/v2/execute";
  const exec = await fetch(execUrl, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...jupAuthHeaders(execUrl) },
    body: JSON.stringify({ signedTransaction, requestId }),
  }).catch(() => null);
  if (!exec?.ok) return null;
  const done = (await exec.json()) as { signature?: string; status?: string };
  if (!done.signature || (done.status && done.status !== "Success")) return null;
  return done.signature;
}

function metaName(router: string): string {
  if (router === "jupiterz") return "JupiterZ";
  if (router === "dflow") return "Jupiter · DFlow";
  if (router === "okx") return "Jupiter · OKX";
  if (router === "metis") return "Jupiter Metis";
  return "Jupiter meta";
}

async function debridgeSwap(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
}): Promise<{ data: string; outAmount: string } | null> {
  const q = new URLSearchParams({
    chainId: "7565164",
    tokenIn: input.inputMint,
    tokenInAmount: String(Math.round(input.amountRaw)),
    tokenOut: input.outputMint,
    tokenOutRecipient: input.owner,
    senderAddress: input.owner,
    slippage: "auto",
  });
  const res = await fetch(`https://dln.debridge.finance/v1.0/chain/transaction?${q}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json()) as { tx?: { data?: string }; tokenOut?: { amount?: string } };
  if (!body.tx?.data || !body.tokenOut?.amount) return null;
  return { data: body.tx.data, outAmount: String(body.tokenOut.amount) };
}

/** Convert spare USDC into just enough SOL for a network fee. No desk fee. A wallet that already has SOL is left alone. */
export async function ensureFeeSol(
  owner: string,
  opts?: { needLamports?: number; reserveRaw?: number; sign?: (tx: string) => Promise<string> },
): Promise<void> {
  const need = opts?.needLamports ?? 4_000_000;
  const reserve = Math.max(0, Math.floor(opts?.reserveRaw ?? 0));
  const bal = (await chainRpc("getBalance", [owner])) as { value?: number };
  if ((bal?.value ?? 0) >= need) return;
  const held = (await chainRpc("getTokenAccountsByOwner", [owner, { mint: USDC }, { encoding: "jsonParsed" }])) as {
    value?: Array<{ account?: { data?: { parsed?: { info?: { tokenAmount?: { amount?: string } } } } } }>;
  };
  const usdc = Number(held?.value?.[0]?.account?.data?.parsed?.info?.tokenAmount?.amount || 0);
  const spare = usdc - reserve;
  if (spare < 150_000) return;
  const priced = await fetch(
    `https://lite-api.jup.ag/swap/v1/quote?inputMint=${USDC}&outputMint=${SOL}&amount=1000000&slippageBps=100`,
    { headers: { accept: "application/json" } },
  ).catch(() => null);
  const quote = priced?.ok ? ((await priced.json()) as { outAmount?: string }) : null;
  const perUsdc = Number(quote?.outAmount || 0);
  if (!(perUsdc > 0)) {
    const rough = Math.min(spare, 1_000_000);
    if (rough >= 150_000) await throughDflow({ owner, inputMint: USDC, outputMint: SOL, amountRaw: rough, outDecimals: 9 });
    return;
  }
  const short = need - (bal?.value ?? 0);
  const raw = Math.min(spare, Math.max(200_000, Math.min(2_000_000, Math.ceil((short / perUsdc) * 1_000_000 * 1.4))));
  const order = await ultraGasless({ owner, inputMint: USDC, outputMint: SOL, amountRaw: raw });
  if (!order) {
    await throughDflow({ owner, inputMint: USDC, outputMint: SOL, amountRaw: raw, outDecimals: 9 });
    return;
  }
  const sign = opts?.sign ?? signSerializedTx;
  let signed = "";
  try {
    signed = await sign(order.transaction);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (/reject|declin|denied|closed/i.test(msg)) throw error;
    return;
  }
  await ultraLand(signed, order.requestId);
}

type Lane = { route: string; out: bigint; outUi: number; sign: () => Promise<string> };

async function sendB64(b64: string, inputMint?: string): Promise<string> {
  const { Buffer } = await import("buffer");
  if (!globalThis.Buffer) globalThis.Buffer = Buffer;
  const { VersionedTransaction } = await import("@solana/web3.js");
  const tx = VersionedTransaction.deserialize(b64ToBytes(b64));
  return guardSwap(tx, inputMint);
}

/** Jupiter Ultra, the meta-aggregator, Raydium, and DFlow, quoted together. Nothing here asks the wallet to sign. */
async function sideQuotes(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
  onlyDirect?: boolean;
  usd?: number;
  feeBps?: number;
  feeLane?: string;
}): Promise<Lane[]> {
  const [ultra, meta, desk, ray, flow] = await Promise.all([
    ultraGasless(input).catch(() => null),
    input.onlyDirect ? Promise.resolve(null) : metaOrder(input).catch(() => null),
    input.onlyDirect ? Promise.resolve(null) : debridgeSwap(input).catch(() => null),
    input.onlyDirect
      ? Promise.resolve(null)
      : raydiumSwap({
          data: { inputMint: input.inputMint, outputMint: input.outputMint, amount: input.amountRaw, owner: input.owner },
        }).catch(() => null),
    import("@/lib/dflow")
      .then(({ dflowExact }) =>
        dflowExact({
          data: { inputMint: input.inputMint, outputMint: input.outputMint, amount: input.amountRaw, owner: input.owner },
        }),
      )
      .catch(() => null),
  ]);
  const rows: Lane[] = [];
  if (ultra && BigInt(ultra.outAmount || "0") > 0n) {
    const order = ultra;
    rows.push({
      route: "Jupiter Ultra",
      out: BigInt(order.outAmount),
      outUi: Number(order.outAmount) / 10 ** input.outDecimals,
      sign: async () => {
        chainFeeSol = 0;
        const signed = await signSerializedTx(order.transaction);
        const sig = await ultraLand(signed, order.requestId);
        if (!sig) throw new Error("Jupiter Ultra did not land.");
        return sig;
      },
    });
  }
  if (meta && BigInt(meta.outAmount || "0") > 0n) {
    const order = meta;
    const band = routeBand(input.usd ?? 0);
    rows.push({
      route: `${metaName(order.router)} · ${band}`,
      out: BigInt(order.outAmount),
      outUi: Number(order.outAmount) / 10 ** input.outDecimals,
      sign: async () => {
        const signed = await signSerializedTx(order.transaction);
        const sig = await metaLand(signed, order.requestId);
        if (!sig) throw new Error(`${metaName(order.router)} did not land.`);
        if ((input.feeBps ?? 0) > 0 && order.router === "jupiterz") {
          try {
            const { takeCut } = await import("@/lib/fee-take");
            await takeCut({ owner: input.owner, usd: input.usd ?? 0, bps: input.feeBps ?? 0, lane: input.feeLane || "hand" });
          } catch {
            noteSkippedFee("JupiterZ won and will not carry the desk fee. The swap already landed.");
          }
        }
        return sig;
      },
    });
  }
  if (desk && BigInt(desk.outAmount || "0") > 0n) {
    const order = desk;
    rows.push({
      route: `deBridge · ${routeBand(input.usd ?? 0)}`,
      out: BigInt(order.outAmount),
      outUi: Number(order.outAmount) / 10 ** input.outDecimals,
      sign: async () => {
        const hex = order.data.startsWith("0x") ? order.data.slice(2) : order.data;
        const { Buffer } = await import("buffer");
        const sig = await sendB64(Buffer.from(hex, "hex").toString("base64"), input.inputMint);
        if ((input.feeBps ?? 0) > 0) {
          try {
            const { takeCut } = await import("@/lib/fee-take");
            await takeCut({ owner: input.owner, usd: input.usd ?? 0, bps: input.feeBps ?? 0, lane: input.feeLane || "hand" });
          } catch {
            noteSkippedFee("deBridge won and will not carry the desk fee. The swap already landed.");
          }
        }
        return sig;
      },
    });
  }
  if (ray && ray.ok && ray.transaction && ray.outAmount && BigInt(ray.outAmount) > 0n) {
    const tx = ray.transaction;
    rows.push({
      route: ray.venue || "Raydium",
      out: BigInt(ray.outAmount),
      outUi: Number(ray.outAmount) / 10 ** input.outDecimals,
      sign: () => sendB64(tx, input.inputMint),
    });
  }
  if (flow && flow.ok && flow.transaction && BigInt(flow.outAmount) > 0n) {
    const quote = flow;
    const tx = flow.transaction;
    rows.push({
      route: quote.venue.startsWith("DFlow") ? quote.venue : `DFlow · ${quote.venue}`,
      out: BigInt(quote.outAmount),
      outUi: Number(quote.outAmount) / 10 ** input.outDecimals,
      sign: async () => {
        const { bindDflowTx } = await import("@/lib/dflow-bind");
        const built = await bindDflowTx(
          {
            quote,
            transaction: tx,
            owner: input.owner,
            inputMint: input.inputMint,
            outputMint: input.outputMint,
            amount: input.amountRaw,
            jupiterOut: "0",
          },
          chainRpc,
        );
        return guardSwap(built, input.inputMint);
      },
    });
  }
  return rows;
}

async function signRichest(rows: Lane[]): Promise<Lane & { signature: string }> {
  const ranked = [...rows].sort((a, b) => (a.out === b.out ? 0 : a.out > b.out ? -1 : 1));
  let last = "No venue built a transaction.";
  for (const row of ranked) {
    if (row.out <= 0n) continue;
    const others = ranked.filter((item) => item !== row && item.out > 0n).map((item) => item.route);
    const route = routerRoute(row.route, others);
    if (typeof window !== "undefined") {
      const { toast } = await import("sonner");
      toast.message(routerToast(row.route, ranked.filter((item) => item.out > 0n).length));
    }
    try {
      const signature = await row.sign();
      return { ...row, route, signature };
    } catch (error) {
      const msg = error instanceof Error ? error.message : last;
      if (routeAfterJupiter(msg) === "stop") throw error;
      last = msg;
    }
  }
  throw new Error(last);
}

/** The curve or the house pool, added beside Jupiter, Ultra, Raydium, and DFlow. A miss here does not drop the others. */
async function bookLanes(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  usd: number;
  alsoCurve?: boolean;
  curveQuote?: string;
}, lanes: Lane[]): Promise<Lane[]> {
  try {
    const { curveLanes } = await import("@/lib/launch-market");
    const extra = await curveLanes({
      owner: input.owner,
      inputMint: input.inputMint,
      outputMint: input.outputMint,
      amountRaw: input.amountRaw,
      usd: input.usd,
      alsoCurve: input.alsoCurve === true,
      curveQuote: input.curveQuote,
    });
    return extra.length ? [...lanes, ...extra] : lanes;
  } catch {
    return lanes;
  }
}

export async function signRoute(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  outDecimals: number;
  usd: number;
  /** A market is 0.10%. A convert (asSwap) is free, including each leg of a two-step convert. */
  batch?: boolean;
  agent?: boolean;
  inDecimals?: number;
  symbol?: string;
  paidSymbol?: string;
  recvSymbol?: string;
  /** The swap desk. The receipt says SOL → USDC, not Sold USDC. */
  asSwap?: boolean;
  refPrice?: number;
  /** Monroe's lane. Omitted keeps the desk's usual quote. */
  onlyDirect?: boolean;
  /** This mint has a launch curve or pool. Ask that lane too. Do not drop Jupiter. */
  alsoCurve?: boolean;
  /** Quote mint on that curve. SOL when omitted. */
  curveQuote?: string;
}): Promise<{ signature: string; outUi: number }> {
  refuseVaultAddress(input.owner);
  requireFunds();
  if (!(input.usd > 0)) throw new Error("Enter an amount.");
  assertPrestockRoute(input.inputMint, input.outputMint);
  const cap = spendCap();
  if (input.usd > cap) throw new Error(`That is about $${input.usd.toFixed(0)}. Your send cap is $${cap}. Raise it on Your money.`);
  if (input.inputMint !== SOL) {
    await ensureFeeSol(input.owner, {
      needLamports: 8_000_000,
      reserveRaw: input.inputMint === USDC ? input.amountRaw : 0,
    });
  }
  let quoted: RouteQuote | undefined;
  let outFlags: Awaited<ReturnType<typeof readMintFlags>>;
  let inFlags: Awaited<ReturnType<typeof readMintFlags>>;
  const quoteStarted = typeof performance !== "undefined" ? performance.now() : Date.now();
  const choice = routePro();
  const startSlip = Math.min(100, Math.max(1, choice.slippageBps));
  const maxImpact = Math.min(1, choice.maxImpact);
  const steps = [startSlip, 50, 80, 100].filter((n, i, all) => n >= startSlip && all.indexOf(n) === i);
  const sellingNow = input.outputMint === USDC || input.outputMint === CASH;
  const laneNow = input.batch ? "batch" : input.agent ? "agent" : "hand";
  const spread = tradeSpread(input.usd, laneNow, sellingNow ? "sell" : "buy", input.owner);
  let usedSlip = startSlip;
  let quoteError: Error | null = null;
  const flags = Promise.all([readMintFlags(input.outputMint), readMintFlags(input.inputMint)]);
  for (const slip of steps) {
    try {
      quoted = await quoteRoute({ ...input, slippageBps: slip, maxImpact, onlyDirect: input.onlyDirect === true, platformFeeBps: spread.bps });
      usedSlip = slip;
      quoteError = null;
      break;
    } catch (error) {
      quoteError = error instanceof Error ? error : new Error("Jupiter did not quote.");
      const msg = quoteError.message;
      if (routeAfterJupiter(msg) === "stop" && !/impact|above the/i.test(msg)) throw quoteError;
    }
  }
  try {
    [outFlags, inFlags] = await flags;
  } catch (error) {
    throw error instanceof Error ? error : new Error("The mint could not be read.");
  }
  quoteMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - quoteStarted);
  if (!quoted) {
    const msg = quoteError?.message || "Jupiter did not quote.";
    if (routeAfterJupiter(msg) === "stop" && !/impact|above the/i.test(msg)) throw quoteError ?? new Error(msg);
    const lanes = await bookLanes(input, await sideQuotes({
      owner: input.owner,
      inputMint: input.inputMint,
      outputMint: input.outputMint,
      amountRaw: input.amountRaw,
      outDecimals: input.outDecimals,
      onlyDirect: input.onlyDirect === true,
      usd: input.usd,
      feeBps: spread.bps,
      feeLane: laneNow,
    }));
    const alt = await signRichest(lanes).catch(() => null);
    if (!alt) throw quoteError ?? new Error(msg);
    try {
      fileFill({
        owner: input.owner,
        symbol: input.recvSymbol || input.symbol || (input.outputMint === USDC ? "USDC" : "Token"),
        title: swapTitle(input),
        side: input.outputMint === USDC || input.outputMint === CASH ? "sell" : "buy",
        usd: input.usd,
        mint: input.outputMint === USDC ? input.inputMint : input.outputMint,
        signature: alt.signature,
        qty: alt.outUi,
        paidUi: input.amountRaw / 10 ** (input.inDecimals ?? (input.inputMint === SOL ? 9 : 6)),
        paidAsset: input.paidSymbol || (input.inputMint === USDC ? "USDC" : input.inputMint === SOL ? "SOL" : undefined),
        receivedAsset: input.recvSymbol || (input.outputMint === USDC ? "USDC" : input.symbol),
        route: alt.route,
        solFee: lastChainFeeSol(),
      });
    } catch {
      /* The wallet already signed. */
    }
    return alt;
  }
  const inDecimals = input.inDecimals ?? (input.inputMint === USDC ? 6 : input.inputMint === SOL ? 9 : 9);
  const ticket = {
    inMint: input.inputMint,
    outMint: input.outputMint,
    inRaw: quoted.inAmount,
    outRaw: quoted.outAmount,
    minRaw: quoted.otherAmountThreshold && /^[1-9]\d*$/.test(quoted.otherAmountThreshold) ? quoted.otherAmountThreshold : quoted.outAmount,
    inDecimals,
    outDecimals: input.outDecimals,
    impactPct: quoted.impact,
    slippageBps: usedSlip,
    shownIn: input.inputMint === USDC ? input.usd : undefined,
    symbol: input.symbol,
    mark: input.inputMint === USDC && input.refPrice && input.refPrice > 0 ? input.refPrice : undefined,
    paused: outFlags.paused || inFlags.paused,
    frozenDefault: outFlags.frozenDefault,
    fees: outFlags.fees,
  };
  const verdict = checkBook(ticket);
  if (!verdict.ok) throw new Error(verdict.line);
  const blocked =
    input.outputMint !== USDC &&
    input.outputMint !== SOL &&
    (await ataBlocked(input.owner, input.outputMint, outFlags.token2022));
  const lanes = await bookLanes(input, await sideQuotes({
    owner: input.owner,
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amountRaw: input.amountRaw,
    outDecimals: input.outDecimals,
    onlyDirect: input.onlyDirect === true,
    usd: input.usd,
    feeBps: spread.bps,
    feeLane: laneNow,
  }));
  if (!blocked && quoted?.outAmount) {
    const held = quoted;
    const at = lanes.findIndex((row) => row.route !== "Jupiter Ultra");
    lanes.splice(at < 0 ? lanes.length : at, 0, {
      route: held.route || "Jupiter",
      out: BigInt(held.outAmount),
      outUi: held.outUi,
      sign: async () => {
        const quote = held.raw;
        if (!quote?.outAmount) throw new Error("Jupiter did not quote.");
        const sellingNow = input.outputMint === USDC || input.outputMint === CASH;
        const laneNow = input.batch ? "batch" : input.agent ? "agent" : "hand";
        const spreadNow = tradeSpread(input.usd, laneNow, sellingNow ? "sell" : "buy", input.owner);
        const feeBody = feeSwapBody(spreadNow.bps);
        const feeAccount = feeBody.feeAccount || deskFeeAccount() || sendaFeeAta();
        let swapTx = "";
        let swapErr = "Jupiter did not build a transaction.";
        const plain = [
          venueSwapBody(quote, input.owner),
          { ...venueSwapBody(quote, input.owner), prioritizationFeeLamports: priorityPlan().chain },
        ];
        const asks = feeAccount && feeBody.platformFeeBps ? plain.map((row) => ({ ...row, ...feeBody })) : plain;
        const pull = async (bodies: typeof asks, quoteBody: RawQuote) => {
          const shaped = bodies.map((row) => ({ ...row, quoteResponse: quoteBody }));
          for (const base of SWAP_URLS) {
            for (const ask of shaped) {
              const swapRes = await fetch(base, {
                method: "POST",
                headers: { "content-type": "application/json", accept: "application/json", ...jupAuthHeaders(base) },
                body: JSON.stringify(ask),
              });
              const text = await swapRes.text();
              try {
                const swap = JSON.parse(text) as { swapTransaction?: string; error?: string };
                if (swap.swapTransaction) {
                  swapTx = swap.swapTransaction;
                  return;
                }
                if (swap.error) swapErr = swap.error;
              } catch {
                if (swapRes.status === 429) swapErr = "Jupiter is busy. Wait a moment.";
              }
            }
            if (swapTx) return;
          }
        };
        await pull(asks, quote);
        if (!swapTx && feeAccount && spread.bps > 0) {
          const { takeCut } = await import("@/lib/fee-take");
          await takeCut({ owner: input.owner, usd: input.usd, bps: spread.bps, lane: laneNow });
          noteSkippedFee(swapErr || "Jupiter did not take the fee account. The USDC cut was signed first.");
          try {
            const bare = await quoteRoute({
              inputMint: input.inputMint,
              outputMint: input.outputMint,
              amountRaw: input.amountRaw,
              outDecimals: input.outDecimals,
              slippageBps: usedSlip,
              maxImpact,
              onlyDirect: input.onlyDirect === true,
            });
            if (bare.raw?.outAmount) await pull(plain, bare.raw);
          } catch {
            /* the fee quote already recorded why */
          }
        }
        if (!swapTx) throw new Error(swapErr);
        return sendB64(swapTx, input.inputMint);
      },
    });
  }
  if (!lanes.length) {
    throw new Error(blocked ? checkBook({ ...ticket, needsAta: true, solLamports: 0 }).line : "No venue built a transaction.");
  }
  const won = await signRichest(lanes);
  quoted = { ...quoted, outUi: won.outUi, route: won.route };
  const signature = won.signature;
  const selling = input.outputMint === USDC || input.outputMint === CASH;
  const symbol = input.symbol || (selling ? "USDC" : "Token");
  const paidUi = Number(quoted.inAmount) / 10 ** inDecimals;
  try {
    fileFill({
      owner: input.owner,
      symbol: input.asSwap ? input.recvSymbol || symbol : symbol,
      title: swapTitle(input),
      side: selling ? "sell" : "buy",
      usd: input.usd,
      mint: selling ? input.inputMint : input.outputMint,
      signature,
      qty: quoted.outUi,
      paidUi: Number.isFinite(paidUi) ? paidUi : undefined,
      paidAsset: input.paidSymbol || (input.inputMint === USDC ? "USDC" : input.inputMint === SOL ? "SOL" : "token"),
      receivedAsset: input.recvSymbol || (selling ? "USDC" : symbol),
      executed: !selling && quoted.outUi > 0 ? input.usd / quoted.outUi : undefined,
      refPrice: input.refPrice,
      quotedUi: quoted.outUi,
      slippageBps: usedSlip,
      impact: quoted.impact,
      route: quoted.route,
      solFee: lastChainFeeSol(),
    });
  } catch {
    /* The wallet already signed. A notice must not look like a failed trade. */
  }
  if (typeof window !== "undefined" && /^\d+$/.test(String(quoted.inAmount))) {
    void import("@/lib/tracked-confirmation.mjs")
      .then(({ confirmTrackedSubmission }) =>
        confirmTrackedSubmission(
          window.localStorage,
          {
            signature,
            owner: input.owner,
            kind: "swap",
            asset: input.inputMint === USDC ? "USDC" : symbol,
            destination: input.outputMint,
            amountRaw: String(quoted.inAmount),
          },
          rpc,
        ),
      )
      .catch(() => undefined);
  }
  return { signature, outUi: quoted.outUi };
}

export async function signStockSwap(input: {
  owner: string;
  mint: string;
  usd: number;
  side: "buy" | "sell";
  tokenAmount?: bigint;
  decimals?: number;
  symbol?: string;
  refPrice?: number;
}): Promise<{ signature: string; outUi: number }> {
  const amount =
    input.side === "buy" ? Math.max(1, Math.round(input.usd * 1e6)) : Number(input.tokenAmount ?? 0n);
  if (!(amount > 0)) throw new Error("Nothing to sell.");
  return signRoute({
    owner: input.owner,
    inputMint: input.side === "buy" ? USDC : input.mint,
    outputMint: input.side === "buy" ? input.mint : USDC,
    amountRaw: amount,
    outDecimals: input.decimals ?? (input.side === "buy" ? 9 : 6),
    usd: input.usd,
    symbol: input.symbol,
    refPrice: input.refPrice,
  });
}
