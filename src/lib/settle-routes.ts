/** Two settlement routes for the same USDC. The one that delivers more is the one that gets signed. */

import { getUsdcBridge } from "@/lib/lifi";
import { chainRpc } from "@/lib/phantom";
import { Buffer } from "buffer";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const SOLANA_DEBRIDGE = "7565164";
const STABLES = [
  { mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", symbol: "USDT" },
  { mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", symbol: "PYUSD" },
  { mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", symbol: "USDG" },
  { mint: "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", symbol: "CASH" },
];

export type SettleRoute = { tool: string; toUi: number; tx: string };

function fail(error: unknown): string {
  return error instanceof Error ? error.message : "That route did not quote.";
}

async function lifiRoute(input: { usd: number; from: string; to: string }): Promise<SettleRoute> {
  const quoted = await getUsdcBridge({ data: { rail: "base", usd: input.usd, fromAddress: input.from, toAddress: input.to } });
  if ("error" in quoted) throw new Error(quoted.error);
  return { tool: quoted.tool || "LI.FI", toUi: quoted.toUi, tx: quoted.tx };
}

async function debridgeRoute(input: { usd: number; from: string; to: string }): Promise<SettleRoute> {
  const raw = String(Math.round(input.usd * 1_000_000));
  const url = new URL("https://dln.debridge.finance/v1.0/dln/order/create-tx");
  url.searchParams.set("srcChainId", SOLANA_DEBRIDGE);
  url.searchParams.set("srcChainTokenIn", USDC);
  url.searchParams.set("srcChainTokenInAmount", raw);
  url.searchParams.set("dstChainId", "8453");
  url.searchParams.set("dstChainTokenOut", BASE_USDC);
  url.searchParams.set("dstChainTokenOutRecipient", input.to);
  url.searchParams.set("srcChainOrderAuthorityAddress", input.from);
  url.searchParams.set("dstChainOrderAuthorityAddress", input.to);
  url.searchParams.set("prependOperatingExpenses", "true");
  const res = await fetch(url, { headers: { accept: "application/json" } });
  const body = (await res.json()) as {
    errorMessage?: string;
    tx?: { data?: string };
    estimation?: { dstChainTokenOut?: { amount?: string } };
  };
  if (!res.ok || !body.tx?.data) throw new Error(body.errorMessage || "deBridge did not build a transaction.");
  const out = Number(body.estimation?.dstChainTokenOut?.amount || 0) / 1e6;
  if (!(out > 0)) throw new Error("deBridge did not price the USDC out.");
  const data = body.tx.data.startsWith("0x") ? Buffer.from(body.tx.data.slice(2), "hex").toString("base64") : body.tx.data;
  return { tool: "deBridge", toUi: out, tx: data };
}

/** Highest USDC out. If the winner cannot be built, the other route is used. */
export async function bestSolanaToBase(input: { usd: number; from: string; to: string }): Promise<SettleRoute> {
  const [left, right] = await Promise.all([
    lifiRoute(input).then((row) => ({ ok: true as const, row })).catch((error) => ({ ok: false as const, error: fail(error) })),
    debridgeRoute(input).then((row) => ({ ok: true as const, row })).catch((error) => ({ ok: false as const, error: fail(error) })),
  ]);
  const rows = [left, right].flatMap((item) => (item.ok ? [item.row] : []));
  if (!rows.length) throw new Error(left.ok ? right.error : left.error);
  rows.sort((a, b) => b.toUi - a.toUi);
  return rows[0];
}

type Bag = { mint: string; raw: number; ui: number };

async function stables(owner: string): Promise<Bag[]> {
  const rows: Bag[] = [];
  const pull = async (mint: string) => {
    const got = (await chainRpc("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed" }]).catch(() => null)) as {
      value?: Array<{ account?: { data?: { parsed?: { info?: { tokenAmount?: { amount?: string; uiAmount?: number } } } } } }>;
    } | null;
    for (const row of got?.value || []) {
      const info = row.account?.data?.parsed?.info;
      const raw = Number(info?.tokenAmount?.amount || 0);
      const ui = Number(info?.tokenAmount?.uiAmount || 0);
      if (raw > 0) rows.push({ mint, raw, ui });
    }
  };
  await pull(USDC);
  for (const row of STABLES) await pull(row.mint);
  return rows;
}

/** If Solana USDC is short, swap another dollar token into USDC first. Phantom signs. */
export async function settleToUsdc(owner: string, usd: number): Promise<string | null> {
  const bag = await stables(owner);
  const usdc = bag.filter((row) => row.mint === USDC).reduce((sum, row) => sum + row.ui, 0);
  if (usdc + 0.02 >= usd) return null;
  const other = STABLES.map((row) => ({ ...row, held: bag.find((item) => item.mint === row.mint) })).find((row) => (row.held?.ui || 0) + 0.02 >= usd);
  if (!other?.held) throw new Error(`This Solana wallet has $${usdc.toFixed(2)} USDC. USDT, PYUSD, USDG, and CASH do not cover $${usd.toFixed(2)} either.`);
  const qs = `inputMint=${other.mint}&outputMint=${USDC}&amount=${Math.floor(other.held.raw)}&slippageBps=40&restrictIntermediateTokens=true`;
  const qres = await fetch(`https://lite-api.jup.ag/swap/v1/quote?${qs}`, { headers: { accept: "application/json" } });
  const quote = (await qres.json()) as { outAmount?: string; error?: string };
  const out = Number(quote.outAmount || 0) / 1e6;
  if (!qres.ok || !(out + 0.05 >= usd)) throw new Error(quote.error || `Jupiter would turn ${other.symbol} into $${out.toFixed(2)}. That does not cover the payout.`);
  const sres = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ quoteResponse: quote, userPublicKey: owner, dynamicComputeUnitLimit: true, wrapAndUnwrapSol: true }),
  });
  const built = (await sres.json()) as { swapTransaction?: string; error?: string };
  if (!built.swapTransaction) throw new Error(built.error || "Jupiter did not build the stable swap.");
  const { sendLifiSolana } = await import("@/lib/lifi-solana");
  const signature = await sendLifiSolana(built.swapTransaction);
  return `${other.symbol} settled to USDC. ${signature.slice(0, 8)}…`;
}
