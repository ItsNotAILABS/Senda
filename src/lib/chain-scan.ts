/** On-chain name and a signature's movements. No explorer API. */

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";

export function borshString(data: Uint8Array, at: number): { text: string; next: number } | null {
  if (at + 4 > data.length) return null;
  const len = data[at] | (data[at + 1] << 8) | (data[at + 2] << 16) | (data[at + 3] << 24);
  if (len < 0 || len > 200 || at + 4 + len > data.length) return null;
  const text = new TextDecoder().decode(data.subarray(at + 4, at + 4 + len)).replace(/\0/g, "").trim();
  return { text, next: at + 4 + len };
}

/** Metaplex metadata account: key, update authority, mint, then name and symbol. */
export function metaplexNames(data: Uint8Array): { name: string; symbol: string } | null {
  if (data.length < 70) return null;
  const name = borshString(data, 1 + 32 + 32);
  if (!name) return null;
  const symbol = borshString(data, name.next);
  if (!symbol?.text || symbol.text.toLowerCase() === "token") return null;
  return { name: name.text.slice(0, 32), symbol: symbol.text.slice(0, 16) };
}

export function extensionSymbol(account: unknown): string {
  const info = (account as { value?: { data?: { parsed?: { info?: { extensions?: Array<{ extension?: string; state?: { symbol?: string; name?: string } }> } } } } } | null)
    ?.value?.data?.parsed?.info;
  const rows = info?.extensions || [];
  for (const row of rows) {
    const symbol = (row.state?.symbol || "").replace(/\0/g, "").trim();
    if (row.extension === "tokenMetadata" && symbol && symbol.toLowerCase() !== "token") return symbol.slice(0, 16);
  }
  return "";
}

type Bal = { mint?: string; owner?: string; uiTokenAmount?: { uiAmount?: number | null; uiAmountString?: string; amount?: string; decimals?: number } };

export type TxLeg = { mint: string; delta: number };

function uiOf(row: Bal["uiTokenAmount"]): number {
  if (!row) return 0;
  if (typeof row.uiAmount === "number") return row.uiAmount;
  if (row.uiAmountString) return Number(row.uiAmountString) || 0;
  if (row.amount && typeof row.decimals === "number") return Number(row.amount) / 10 ** row.decimals;
  return 0;
}

/** What this signer gained and paid, plus the network fee in SOL. */
export function txLegs(tx: unknown, owner = ""): { feeSol: number; legs: TxLeg[] } {
  const meta = (tx as { meta?: { fee?: number; preTokenBalances?: Bal[]; postTokenBalances?: Bal[] } } | null)?.meta;
  const keys = (tx as { transaction?: { message?: { accountKeys?: Array<{ pubkey?: string; signer?: boolean } | string> } } } | null)
    ?.transaction?.message?.accountKeys || [];
  const signer = owner || keys.map((key) => (typeof key === "string" ? key : key.pubkey || "")).find((key, i) => {
    const row = keys[i];
    return typeof row !== "string" && row.signer;
  }) || (typeof keys[0] === "string" ? keys[0] : keys[0]?.pubkey || "");
  const pre = new Map<string, number>();
  const post = new Map<string, number>();
  for (const row of meta?.preTokenBalances || []) {
    if (row.owner === signer && row.mint) pre.set(row.mint, (pre.get(row.mint) || 0) + uiOf(row.uiTokenAmount));
  }
  for (const row of meta?.postTokenBalances || []) {
    if (row.owner === signer && row.mint) post.set(row.mint, (post.get(row.mint) || 0) + uiOf(row.uiTokenAmount));
  }
  const legs: TxLeg[] = [];
  for (const mint of new Set([...pre.keys(), ...post.keys()])) {
    const delta = (post.get(mint) || 0) - (pre.get(mint) || 0);
    if (Math.abs(delta) > 1e-9) legs.push({ mint, delta });
  }
  return { feeSol: (meta?.fee || 0) / 1e9, legs };
}

/** The asset this signature received. USDC is used only when nothing else came in. */
export function receivedMint(tx: unknown, owner = ""): string {
  const legs = txLegs(tx, owner).legs.filter((leg) => leg.delta > 0 && leg.mint !== SOL);
  const other = legs.find((leg) => leg.mint !== USDC);
  return (other || legs[0])?.mint || "";
}
