/** The four reads a Whop agent was blocked on. One node. The ledger is still read from the pool. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { askNode } from "@/lib/solana-nodes";
import { cachedJson } from "@/lib/net-cache";
import { usdcFeeAccount } from "@/lib/desk-fee";
import { SENDA_USDC } from "@/lib/senda-receive";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const NODE_FEE_USD = 0.001;

export function nodeFee() {
  return {
    serviceFeeUsd: NODE_FEE_USD,
    asset: "USDC",
    mint: USDC,
    useFeeWallet: true,
    feeWallet: SENDA_USDC,
    feeAccount: usdcFeeAccount(),
    note: "Yes. The $0.001 is USDC to this fee account, which is Account 2. Whop charges it. This read does not pull it, and it is not the trade spread.",
  };
}

function key(value: unknown, label: string): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!KEY.test(raw)) throw new Error(`Pass a ${label}.`);
  return raw;
}

async function prices(ids: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const list = [...new Set(ids.filter((id) => KEY.test(id)))].slice(0, 80);
  if (!list.length) return out;
  const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${list.join(",")}`, 8_000);
  if (!r.ok || !r.body || typeof r.body !== "object") return out;
  const body = r.body as Record<string, { usdPrice?: number }>;
  for (const id of list) {
    const n = Number(body[id]?.usdPrice) || 0;
    if (n > 0) out[id] = n;
  }
  return out;
}

type Largest = { address?: string; amount?: string; decimals?: number; uiAmount?: number | null };

const holderMem = new Map<string, { at: number; body: Awaited<ReturnType<typeof holdersOf>> }>();

export async function holdersOf(mint: string) {
  const id = key(mint, "mint");
  const kept = holderMem.get(id);
  if (kept && Date.now() - kept.at < 60_000) return kept.body;
  const [chainLargest, supply, listed, book] = await Promise.all([
    askNode("getTokenLargestAccounts", [id, { commitment: "confirmed" }]).catch(() => null),
    askNode("getTokenSupply", [id, { commitment: "confirmed" }]).catch(() => null),
    cachedJson(`https://lite-api.jup.ag/tokens/v2/search?query=${id}`, 20_000).catch(() => null),
    cachedJson(`https://datapi.jup.ag/v1/holders/${id}`, 30_000).catch(() => null),
  ]);
  const chainRows = ((chainLargest?.result as { value?: Largest[] } | null)?.value || []).filter((row) => row.address);
  const supplyUi = Number((supply?.result as { value?: { uiAmount?: number } } | null)?.value?.uiAmount) || 0;
  let holderCount = 0;
  let symbol = "";
  if (listed?.ok && Array.isArray(listed.body)) {
    const hit = (listed.body as Array<{ id?: string; symbol?: string; holderCount?: number }>).find((row) => row.id === id);
    holderCount = Number(hit?.holderCount) || 0;
    symbol = hit?.symbol || "";
  }
  const reported = book?.ok && book.body && typeof book.body === "object" ? (book.body as { holders?: Array<{ address?: string; amount?: number; solBalanceDisplay?: number; tags?: Array<{ name?: string }> }>; count?: number }) : null;
  if (Number(reported?.count) > 0) holderCount = Number(reported?.count);
  const fromBook = (reported?.holders || [])
    .filter((row) => row.address)
    .map((row) => {
      const ui = Number(row.amount) || 0;
      return {
        address: row.address as string,
        amount: String(row.amount || 0),
        ui,
        pct: supplyUi > 0 && ui > 0 ? (ui / supplyUi) * 100 : 0,
        sol: Number(row.solBalanceDisplay) || 0,
        tag: row.tags?.[0]?.name || "",
      };
    });
  const fromChain = chainRows.map((row) => {
    const ui = Number(row.uiAmount) || 0;
    return { address: row.address as string, amount: row.amount || "0", ui, pct: supplyUi > 0 && ui > 0 ? (ui / supplyUi) * 100 : 0, sol: 0, tag: "" };
  });
  const largest = fromBook.length >= fromChain.length ? fromBook : fromChain;
  const top10 = largest.slice(0, 10).reduce((sum, row) => sum + row.pct, 0);
  const listedPct = largest.reduce((sum, row) => sum + row.pct, 0);
  const result = {
    mint: id,
    symbol,
    holderCount,
    supply: supplyUi,
    listed: largest.length,
    complete: holderCount > 0 ? largest.length >= holderCount : largest.length > 0,
    top10Pct: top10,
    listedPct,
    largest,
    note: holderCount > largest.length ? `${largest.length.toLocaleString("en-US")} largest accounts are on this page. ${holderCount.toLocaleString("en-US")} holders exist. The public book does not hand over the rest.` : "",
    signs: false,
  };
  holderMem.set(id, { at: Date.now(), body: result });
  return result;
}

type ParsedAccount = {
  pubkey?: string;
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: { uiAmount?: number | null };
        };
      };
    };
  };
};

async function tokensOf(owner: string, program: string) {
  const row = await askNode("getTokenAccountsByOwner", [owner, { programId: program }, { encoding: "jsonParsed", commitment: "confirmed" }]).catch(() => null);
  const value = (row?.result as { value?: ParsedAccount[] } | null)?.value || [];
  const out: Array<{ mint: string; ui: number }> = [];
  for (const item of value) {
    const info = item.account?.data?.parsed?.info;
    const ui = Number(info?.tokenAmount?.uiAmount) || 0;
    if (!info?.mint || !(ui > 0)) continue;
    out.push({ mint: info.mint, ui });
  }
  return out;
}

export async function walletOf(address: string) {
  const owner = key(address, "address");
  const [lamports, token, token22] = await Promise.all([
    askNode("getBalance", [owner, { commitment: "confirmed" }]),
    tokensOf(owner, TOKEN),
    tokensOf(owner, TOKEN_2022),
  ]);
  const sol = (Number((lamports.result as { value?: number } | null)?.value) || 0) / 1e9;
  const held = new Map<string, number>();
  for (const row of [...token, ...token22]) held.set(row.mint, (held.get(row.mint) || 0) + row.ui);
  const mark = await prices([SOL, ...held.keys()]);
  const lines = [...held.entries()]
    .map(([mint, ui]) => ({ mint, ui, usd: ui * (mark[mint] || 0) }))
    .sort((a, b) => b.usd - a.usd)
    .slice(0, 40);
  const solUsd = sol * (mark[SOL] || 0);
  const tokenUsd = lines.reduce((sum, row) => sum + row.usd, 0);
  return {
    address: owner,
    sol,
    solUsd,
    tokens: lines,
    usd: solUsd + tokenUsd,
    unmarked: lines.filter((row) => !(row.usd > 0)).length,
    signs: false,
  };
}

type ParsedTx = {
  blockTime?: number | null;
  meta?: { err?: unknown; fee?: number; preTokenBalances?: TokenBal[]; postTokenBalances?: TokenBal[] };
  transaction?: { message?: { accountKeys?: Array<{ pubkey?: string } | string> } };
};

type TokenBal = { owner?: string; mint?: string; uiTokenAmount?: { uiAmount?: number | null } };

function moved(tx: ParsedTx, owner: string): string {
  const pre = new Map<string, number>();
  const post = new Map<string, number>();
  for (const row of tx.meta?.preTokenBalances || []) {
    if (row.owner === owner && row.mint) pre.set(row.mint, Number(row.uiTokenAmount?.uiAmount) || 0);
  }
  for (const row of tx.meta?.postTokenBalances || []) {
    if (row.owner === owner && row.mint) post.set(row.mint, Number(row.uiTokenAmount?.uiAmount) || 0);
  }
  const mints = new Set([...pre.keys(), ...post.keys()]);
  const parts: string[] = [];
  for (const mint of mints) {
    const delta = (post.get(mint) || 0) - (pre.get(mint) || 0);
    if (Math.abs(delta) < 1e-9) continue;
    parts.push(`${delta > 0 ? "+" : ""}${delta} ${mint.slice(0, 4)}`);
  }
  return parts.slice(0, 3).join(", ");
}

export async function historyOf(address: string, limit: number) {
  const owner = key(address, "address");
  const n = Math.max(1, Math.min(25, Math.floor(limit) || 10));
  const sigs = await askNode("getSignaturesForAddress", [owner, { limit: n }]);
  const rows = (Array.isArray(sigs.result) ? sigs.result : []) as Array<{ signature?: string; slot?: number; err?: unknown; blockTime?: number | null; memo?: string | null }>;
  const head = rows.slice(0, 8).filter((row) => row.signature);
  const full = await Promise.all(
    head.map((row) =>
      askNode("getTransaction", [row.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]).catch(() => null),
    ),
  );
  const bySig = new Map(head.map((row, i) => [row.signature, full[i]?.result as ParsedTx | null]));
  return {
    address: owner,
    rows: rows.filter((row) => row.signature).map((row) => {
      const tx = bySig.get(row.signature || "") || null;
      return {
        signature: row.signature,
        slot: row.slot || 0,
        time: row.blockTime || tx?.blockTime || null,
        ok: !row.err && !tx?.meta?.err,
        feeLamports: Number(tx?.meta?.fee) || 0,
        change: tx ? moved(tx, owner) : "",
        memo: row.memo || "",
      };
    }),
    signs: false,
  };
}

export async function feeOf(computeUnits = 200_000) {
  const cu = Math.max(1_000, Math.min(1_400_000, Math.floor(computeUnits) || 200_000));
  const recent = await askNode("getRecentPrioritizationFees", []).catch(() => null);
  const nums = (Array.isArray(recent?.result) ? recent.result : [])
    .map((row) => Number((row as { prioritizationFee?: number }).prioritizationFee) || 0)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  const micro = nums.length ? nums[Math.floor(nums.length / 2)] : 0;
  const priority = Math.ceil((micro * cu) / 1_000_000);
  const lamports = 5_000 + priority;
  const mark = await prices([SOL]);
  const sol = lamports / 1e9;
  return {
    ...nodeFee(),
    chain: {
      signatures: 1,
      computeUnits: cu,
      baseLamports: 5_000,
      priorityLamports: priority,
      lamports,
      sol,
      usd: sol * (mark[SOL] || 0),
    },
    signs: false,
  };
}

const Key = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

export const readHolders = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ mint: Key }).parse(input))
  .handler(async ({ data }) => holdersOf(data.mint));

export const readWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: Key }).parse(input))
  .handler(async ({ data }) => walletOf(data.address));

export const readHistory = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: Key, limit: z.number().optional() }).parse(input))
  .handler(async ({ data }) => historyOf(data.address, data.limit || 25));

export const readNodeFee = createServerFn({ method: "GET" }).handler(async () => feeOf());

