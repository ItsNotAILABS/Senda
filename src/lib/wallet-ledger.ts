import { rpc } from "@/lib/phantom";

export type LedgerAction = "Funding" | "Received" | "Sent" | "Trade" | "Failed" | "Chain";

export type LedgerRow = {
  signature: string;
  slot: number;
  time: number | null;
  action: LedgerAction;
  asset: string;
  amount: number;
  from: string;
  to: string;
  fee: number;
};

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const WSOL = "So11111111111111111111111111111111111111112";
const SYSTEM = "11111111111111111111111111111111";

const SYMBOLS: Record<string, string> = {
  [USDC]: "USDC",
  [USDT]: "USDT",
  [WSOL]: "SOL",
};

type TokenAmt = { uiAmount?: number | null; uiAmountString?: string; amount?: string; decimals?: number };
type TokenBal = { mint?: string; owner?: string; uiTokenAmount?: TokenAmt };
type Ix = { program?: string; programId?: string; parsed?: { type?: string; info?: Record<string, unknown> } };
type ChainTx = {
  slot?: number;
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    fee?: number;
    preBalances?: number[];
    postBalances?: number[];
    preTokenBalances?: TokenBal[];
    postTokenBalances?: TokenBal[];
    innerInstructions?: Array<{ instructions?: Ix[] }>;
  };
  transaction?: { message?: { accountKeys?: Array<string | { pubkey?: string }>; instructions?: Ix[] } };
};

function symbolOf(mint: string): string {
  if (!mint || mint === "SOL") return "SOL";
  return SYMBOLS[mint] || `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

function ui(amount: TokenAmt | undefined): number {
  if (!amount) return 0;
  if (typeof amount.uiAmount === "number") return amount.uiAmount;
  if (amount.uiAmountString) return Number(amount.uiAmountString) || 0;
  if (amount.amount && typeof amount.decimals === "number") return Number(amount.amount) / 10 ** amount.decimals;
  return 0;
}

function keysOf(tx: ChainTx): string[] {
  const keys = tx.transaction?.message?.accountKeys;
  if (!Array.isArray(keys)) return [];
  return keys.map((key) => (typeof key === "string" ? key : String(key?.pubkey || "")));
}

function instructionsOf(tx: ChainTx): Ix[] {
  const outer = tx.transaction?.message?.instructions ?? [];
  const inner = (tx.meta?.innerInstructions ?? []).flatMap((row) => row.instructions ?? []);
  return [...outer, ...inner];
}

function tokenDeltas(tx: ChainTx, owner: string): { mint: string; delta: number }[] {
  const pre = new Map<string, number>();
  const post = new Map<string, number>();
  for (const row of tx.meta?.preTokenBalances ?? []) {
    if (row.owner !== owner || !row.mint) continue;
    pre.set(row.mint, (pre.get(row.mint) || 0) + ui(row.uiTokenAmount));
  }
  for (const row of tx.meta?.postTokenBalances ?? []) {
    if (row.owner !== owner || !row.mint) continue;
    post.set(row.mint, (post.get(row.mint) || 0) + ui(row.uiTokenAmount));
  }
  const out: { mint: string; delta: number }[] = [];
  for (const mint of new Set([...pre.keys(), ...post.keys()])) {
    const delta = Math.round(((post.get(mint) || 0) - (pre.get(mint) || 0)) * 1e6) / 1e6;
    if (Math.abs(delta) > 0) out.push({ mint, delta });
  }
  return out;
}

function otherOwner(tx: ChainTx, mint: string, owner: string): string {
  const rows = [...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])];
  return rows.find((row) => row.mint === mint && row.owner && row.owner !== owner)?.owner || "";
}

/** One signature, read from a parsed transaction. Null when it is only the network fee. */
export function classifyLedger(owner: string, signature: string, slot: number, time: number | null, tx: ChainTx | null, failed: boolean): LedgerRow | null {
  if (!tx) {
    return { signature, slot, time, action: failed ? "Failed" : "Chain", asset: "", amount: 0, from: owner, to: "", fee: 0 };
  }
  const keys = keysOf(tx);
  const index = keys.indexOf(owner);
  const pre = index >= 0 ? Number(tx.meta?.preBalances?.[index] || 0) : 0;
  const post = index >= 0 ? Number(tx.meta?.postBalances?.[index] || 0) : 0;
  const fee = Number(tx.meta?.fee || 0);
  const solDelta = (post - pre) / 1e9;
  const moves: { lamports: number; source: string; destination: string }[] = [];
  for (const ix of instructionsOf(tx)) {
    const type = ix.parsed?.type;
    const info = ix.parsed?.info;
    if (!info) continue;
    const system = ix.program === "system" || ix.programId === SYSTEM;
    if (!system || (type !== "transfer" && type !== "transferWithSeed")) continue;
    const source = String(info.source || "");
    const destination = String(info.destination || "");
    const lamports = Number(info.lamports || 0);
    if (!(lamports > 0)) continue;
    if (source === owner || destination === owner) moves.push({ lamports, source, destination });
  }
  const tokens = tokenDeltas(tx, owner);
  const up = tokens.filter((row) => row.delta > 0);
  const down = tokens.filter((row) => row.delta < 0);
  const feeSol = fee / 1e9;
  const meaningfulSol = Math.abs(solDelta) > feeSol + 0.000002;
  if (tx.meta?.err || failed) {
    return { signature, slot, time: tx.blockTime ?? time, action: "Failed", asset: "SOL", amount: feeSol, from: owner, to: "", fee: feeSol };
  }
  const at = tx.blockTime ?? time;
  if ((down.length && up.length) || (down.length && solDelta > 0.000002) || (up.length && solDelta < -(feeSol + 0.000002))) {
    const got = up[0];
    const gave = down[0];
    const gotAsset = got ? symbolOf(got.mint) : "SOL";
    const gaveAsset = gave ? symbolOf(gave.mint) : "SOL";
    const amount = got ? got.delta : Math.max(solDelta, 0);
    return { signature, slot, time: at, action: "Trade", asset: gotAsset, amount, from: gaveAsset, to: gotAsset, fee: feeSol };
  }
  const out = moves.filter((row) => row.source === owner);
  const inn = moves.filter((row) => row.destination === owner);
  if (out.length) {
    const destinations = [...new Set(out.map((row) => row.destination))];
    const amount = out.reduce((sum, row) => sum + row.lamports, 0) / 1e9;
    return {
      signature,
      slot,
      time: at,
      action: "Funding",
      asset: "SOL",
      amount,
      from: owner,
      to: destinations.length > 1 ? `${destinations.length} wallets` : destinations[0] || "",
      fee: feeSol,
    };
  }
  if (inn.length) {
    const sources = [...new Set(inn.map((row) => row.source))];
    const amount = inn.reduce((sum, row) => sum + row.lamports, 0) / 1e9;
    return {
      signature,
      slot,
      time: at,
      action: "Received",
      asset: "SOL",
      amount,
      from: sources.length > 1 ? `${sources.length} wallets` : sources[0] || "",
      to: owner,
      fee: feeSol,
    };
  }
  if (down.length) {
    const row = down[0];
    return { signature, slot, time: at, action: "Sent", asset: symbolOf(row.mint), amount: Math.abs(row.delta), from: owner, to: otherOwner(tx, row.mint, owner), fee: feeSol };
  }
  if (up.length) {
    const row = up[0];
    return { signature, slot, time: at, action: "Received", asset: symbolOf(row.mint), amount: row.delta, from: otherOwner(tx, row.mint, owner), to: owner, fee: feeSol };
  }
  if (meaningfulSol && solDelta < 0) {
    return { signature, slot, time: at, action: "Funding", asset: "SOL", amount: Math.max(0, Math.abs(solDelta) - feeSol), from: owner, to: "", fee: feeSol };
  }
  if (meaningfulSol && solDelta > 0) {
    return { signature, slot, time: at, action: "Received", asset: "SOL", amount: solDelta, from: "", to: owner, fee: feeSol };
  }
  return null;
}

async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const at = cursor;
      cursor += 1;
      out[at] = await fn(items[at]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, () => worker()));
  return out;
}

/** Funding, sends, and trades on this address. Read from the chain. Nothing is invented. */
export async function readWalletLedger(owner: string, before?: string): Promise<{ rows: LedgerRow[]; next: string }> {
  const cfg: { limit: number; before?: string } = { limit: 16 };
  if (before) cfg.before = before;
  const listed = (await rpc("getSignaturesForAddress", [owner, cfg], true)) as Array<{
    signature?: string;
    slot?: number;
    blockTime?: number | null;
    err?: unknown;
  }> | null;
  const sigs = (Array.isArray(listed) ? listed : []).filter((row) => row.signature);
  const parsed = await mapPool(sigs, 4, async (row) => {
    const tx = (await rpc(
      "getTransaction",
      [row.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
      true,
    ).catch(() => null)) as ChainTx | null;
    return classifyLedger(owner, String(row.signature), Number(row.slot || tx?.slot || 0), row.blockTime ?? null, tx, Boolean(row.err));
  });
  const rows = parsed.filter((row): row is LedgerRow => Boolean(row));
  const next = sigs.length === 16 ? String(sigs[sigs.length - 1]?.signature || "") : "";
  return { rows, next };
}
