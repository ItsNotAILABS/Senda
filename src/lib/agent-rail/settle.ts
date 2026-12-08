/** Confirmed exact USDC, then a settlement receipt. The receipt is what the desk keeps. */

import { PublicKey } from "@solana/web3.js";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const SOLANA_EXACT_NETWORK = "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp";
const BOOK = "senda.x402.settlements";

const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

export type Settlement = {
  success: true;
  transaction: string;
  network: typeof SOLANA_EXACT_NETWORK;
  payer: string;
  payTo: string;
  amount: string;
  asset: typeof USDC;
  resource: string;
  settledAt: string;
};

export type ExactProof =
  | { ok: true; signature: string; payer: string; amount: string; line: string; settlement: Settlement }
  | { ok: false; line: string };

type Move = { mint?: string; destination?: string; authority?: string; tokenAmount?: { amount?: string } };

export function payeeAccount(owner: string): string {
  return PublicKey.findProgramAddressSync(
    [new PublicKey(owner).toBuffer(), TOKEN.toBuffer(), new PublicKey(USDC).toBuffer()],
    ATA,
  )[0].toBase58();
}

export function asSettlement(input: {
  signature: string;
  payer: string;
  payTo: string;
  amount: string;
  resource: string;
  at?: string;
}): Settlement {
  return {
    success: true,
    transaction: input.signature,
    network: SOLANA_EXACT_NETWORK,
    payer: input.payer,
    payTo: input.payTo,
    amount: input.amount,
    asset: USDC,
    resource: input.resource,
    settledAt: input.at || new Date().toISOString(),
  };
}

export function loadSettlements(): Settlement[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(BOOK) || "[]") as Settlement[];
    return Array.isArray(rows) ? rows.filter((row) => row?.success === true && typeof row.transaction === "string") : [];
  } catch {
    return [];
  }
}

export function saveSettlement(row: Settlement) {
  if (typeof localStorage === "undefined") return;
  const next = [row, ...loadSettlements().filter((item) => item.transaction !== row.transaction)].slice(0, 40);
  localStorage.setItem(BOOK, JSON.stringify(next));
}

/** The transfer has to be USDC, the exact raw amount, and the payee's token account. */
export function matchExact(input: {
  err: unknown;
  moves: Move[];
  payTo: string;
  amount: string;
}): { ok: true; payer: string } | { ok: false; line: string } {
  if (input.err) return { ok: false, line: "The transaction landed, and it failed." };
  let dest = "";
  try {
    dest = payeeAccount(input.payTo);
  } catch {
    return { ok: false, line: "The payee is not a Solana address." };
  }
  const hit = input.moves.find((row) => row.mint === USDC && row.destination === dest && row.tokenAmount?.amount === input.amount);
  if (!hit) return { ok: false, line: "The transaction is real, and it is not this ticket. The amount or the payee does not match." };
  if (!hit.authority) return { ok: false, line: "The transfer has no signer to name." };
  return { ok: true, payer: hit.authority };
}

function movesOf(body: unknown): { err: unknown; moves: Move[] } {
  const value = body as {
    meta?: { err?: unknown; innerInstructions?: Array<{ instructions?: unknown[] }> };
    transaction?: { message?: { instructions?: unknown[] } };
  };
  const bag: Move[] = [];
  const take = (row: unknown) => {
    if (!row || typeof row !== "object") return;
    const parsed = (row as { parsed?: { type?: string; info?: Move } }).parsed;
    if (parsed?.type === "transferChecked" && parsed.info) bag.push(parsed.info);
  };
  for (const row of value.transaction?.message?.instructions ?? []) take(row);
  for (const group of value.meta?.innerInstructions ?? []) for (const row of group.instructions ?? []) take(row);
  return { err: value.meta?.err ?? null, moves: bag };
}

async function readTx(signature: string): Promise<unknown> {
  const urls = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
  let last = "The chain did not answer.";
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "getTransaction",
          params: [signature, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }],
        }),
      });
      const json = (await res.json()) as { result?: unknown; error?: { message?: string } };
      if (json.error) {
        last = json.error.message || last;
        continue;
      }
      return json.result ?? null;
    } catch (error) {
      last = error instanceof Error ? error.message : last;
    }
  }
  throw new Error(last);
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Read the signature until it confirms, then write the settlement. The resource stays shut until this matches. */
export async function proveExact(signature: string, payTo: string, amount: string, resource = "/agents/meter"): Promise<ExactProof> {
  let body: unknown = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    body = await readTx(signature);
    if (body) break;
    if (attempt < 3) await wait(1500);
  }
  if (!body) return { ok: false, line: "Not confirmed. The send is still pending, so nothing was settled." };
  const matched = matchExact({ ...movesOf(body), payTo, amount });
  if (!matched.ok) return matched;
  const settlement = asSettlement({ signature, payer: matched.payer, payTo, amount, resource });
  saveSettlement(settlement);
  const shown = (Number(amount) / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return {
    ok: true,
    signature,
    payer: matched.payer,
    amount,
    settlement,
    line: `Settled. $${shown} USDC from ${matched.payer.slice(0, 4)}…${matched.payer.slice(-4)}.`,
  };
}
