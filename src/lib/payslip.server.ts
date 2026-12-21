import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readHost, writeHost } from "@/lib/host-dir";
import { askNode } from "@/lib/solana-nodes";
import { USDC_MINT, readSlip } from "@/lib/payslip";

type Row = { hash: string; amount: string; mint: string; issuer: string; exp: number; redeemed: string };

async function book(): Promise<Row[]> {
  const raw = await readHost("payslip-book.json");
  if (!raw) return [];
  const parsed = JSON.parse(raw) as Row[];
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((row) => row && typeof row.hash === "string" && typeof row.amount === "string");
}

async function save(rows: Row[]) {
  await writeHost("payslip-book.json", JSON.stringify(rows));
}

async function usdcRaw(owner: string): Promise<bigint> {
  const { result } = await askNode("getTokenAccountsByOwner", [owner, { mint: USDC_MINT }, { encoding: "jsonParsed" }]);
  const value = (result as { value?: Array<{ account?: { data?: { parsed?: { info?: { tokenAmount?: { amount?: string } } } } } }> } | null)?.value ?? [];
  return value.reduce((sum, row) => sum + BigInt(row.account?.data?.parsed?.info?.tokenAmount?.amount || "0"), 0n);
}

export const openSlip = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ slip: z.string().min(100).max(400) }).parse(input))
  .handler(async ({ data }) => {
    const slip = readSlip(data.slip);
    if (slip.mint !== USDC_MINT) return { ok: false as const, error: "This slip is not USDC." };
    if (slip.exp * 1000 <= Date.now()) return { ok: false as const, error: "That slip is already expired." };
    const rows = await book();
    if (rows.some((row) => row.hash === slip.hash)) return { ok: false as const, error: "That claim already exists." };
    const live = rows.filter((row) => row.issuer === slip.issuer && !row.redeemed && row.exp * 1000 > Date.now());
    const openAmount = live.reduce((sum, row) => sum + BigInt(row.amount), 0n);
    const have = await usdcRaw(slip.issuer);
    if (openAmount + slip.amount > have) return { ok: false as const, error: "That would pass the USDC in the issuer wallet. Nothing was issued." };
    rows.push({ hash: slip.hash, amount: slip.amount.toString(), mint: slip.mint, issuer: slip.issuer, exp: slip.exp, redeemed: "" });
    await save(rows);
    return { ok: true as const, hash: slip.hash };
  });

export const slipState = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ hash: z.string().length(64) }).parse(input))
  .handler(async ({ data }) => {
    const row = (await book()).find((item) => item.hash === data.hash);
    if (!row) return { state: "unknown" as const };
    if (row.redeemed) return { state: "redeemed" as const };
    if (row.exp * 1000 <= Date.now()) return { state: "expired" as const };
    return { state: "good" as const };
  });

export const closeSlip = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ hash: z.string().length(64), signature: z.string().min(32).max(100), to: z.string().min(32).max(50) }).parse(input))
  .handler(async ({ data }) => {
    const rows = await book();
    const row = rows.find((item) => item.hash === data.hash);
    if (!row) return { ok: false as const, error: "Unknown slip." };
    if (row.redeemed) return { ok: false as const, error: "Already paid." };
    if (row.exp * 1000 <= Date.now()) return { ok: false as const, error: "Expired. Nothing was paid." };
    const { result } = await askNode("getTransaction", [data.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]);
    const tx = result as { meta?: { err?: unknown; preTokenBalances?: Bal[]; postTokenBalances?: Bal[] } } | null;
    if (!tx || tx.meta?.err) return { ok: false as const, error: "The chain has not shown that send." };
    const before = rawOf(tx.meta.preTokenBalances, row.issuer);
    const after = rawOf(tx.meta.postTokenBalances, row.issuer);
    const got = rawOf(tx.meta.postTokenBalances, data.to) - rawOf(tx.meta.preTokenBalances, data.to);
    if (before - after < BigInt(row.amount) || got < BigInt(row.amount)) return { ok: false as const, error: "That signature did not pay this slip." };
    row.redeemed = data.signature;
    await save(rows);
    return { ok: true as const };
  });

type Bal = { owner?: string; mint?: string; uiTokenAmount?: { amount?: string } };

function rawOf(rows: Bal[] | undefined, owner: string): bigint {
  let n = 0n;
  for (const row of rows ?? []) {
    if (row.mint === USDC_MINT && row.owner === owner) n += BigInt(row.uiTokenAmount?.amount || "0");
  }
  return n;
}
