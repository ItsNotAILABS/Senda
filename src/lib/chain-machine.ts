/** Read-only mainnet tape. An address is a file. A signature is a program. Nothing here can sign. */

const B58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function chainKind(q: string): "account" | "tx" | "" {
  const s = q.trim();
  if (!B58.test(s)) return "";
  if (s.length >= 86 && s.length <= 90) return "tx";
  if (s.length >= 32 && s.length <= 44) return "account";
  return "";
}

export type TokenHold = { mint: string; amount: string; decimals: number; ui: string };
export type SigRow = { signature: string; slot: number; err: boolean; time: number | null };
export type AccountTape = {
  address: string;
  lamports: number;
  sol: string;
  tokens: TokenHold[];
  tokensRead: boolean;
  recent: SigRow[];
  via: string;
};

export type SolMove = { address: string; lamports: number; sol: string };
export type TokenMove = { mint: string; owner: string; delta: string; ui: string };
export type TxTape = {
  signature: string;
  found: boolean;
  slot: number;
  time: number | null;
  feeLamports: number;
  feeSol: string;
  failed: boolean;
  err: string;
  sol: SolMove[];
  tokens: TokenMove[];
  via: string;
};

export function formatLamports(lamports: number, signed = false): string {
  if (!Number.isFinite(lamports)) return "0";
  const neg = lamports < 0;
  const abs = Math.abs(Math.trunc(lamports));
  const whole = Math.floor(abs / 1_000_000_000);
  const frac = String(abs % 1_000_000_000).padStart(9, "0").replace(/0+$/, "");
  const body = frac ? `${whole}.${frac}` : String(whole);
  if (!signed || lamports === 0) return neg ? `-${body}` : body;
  return `${neg ? "-" : "+"}${body}`;
}

export function formatAtoms(amount: string, decimals: number, signed = false): string {
  let raw: bigint;
  try {
    raw = BigInt(amount);
  } catch {
    return amount;
  }
  const places = Math.max(0, Math.min(18, decimals));
  const neg = raw < 0n;
  const abs = neg ? -raw : raw;
  const scale = 10n ** BigInt(places);
  const whole = abs / scale;
  const frac = places === 0 ? "" : (abs % scale).toString().padStart(places, "0").replace(/0+$/, "");
  const body = frac ? `${whole.toString()}.${frac}` : whole.toString();
  if (!signed || raw === 0n) return neg ? `-${body}` : body;
  return `${neg ? "-" : "+"}${body}`;
}

type TokenInfo = { mint?: string; tokenAmount?: { amount?: string; decimals?: number; uiAmountString?: string } };

function tokenInfo(row: unknown): TokenInfo | null {
  if (!row || typeof row !== "object") return null;
  const data = (row as { account?: { data?: { parsed?: { info?: TokenInfo } } } }).account?.data?.parsed?.info;
  return data?.mint ? data : null;
}

function sigRows(raw: unknown): SigRow[] {
  if (!Array.isArray(raw)) return [];
  const out: SigRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as { signature?: string; slot?: number; err?: unknown; blockTime?: number | null };
    if (!row.signature) continue;
    out.push({
      signature: row.signature,
      slot: Number(row.slot) || 0,
      err: row.err != null,
      time: typeof row.blockTime === "number" ? row.blockTime : null,
    });
    if (out.length >= 12) break;
  }
  return out;
}

export function parseAccount(address: string, balance: unknown, tokens: unknown, signatures: unknown, via: string, tokensRead: boolean): AccountTape {
  const lamports = Number((balance as { value?: number } | null)?.value || 0);
  const holds: TokenHold[] = [];
  const value = (tokens as { value?: unknown[] } | null)?.value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const info = tokenInfo(item);
      const amount = info?.tokenAmount?.amount || "0";
      if (!info?.mint || amount === "0") continue;
      const decimals = Number(info.tokenAmount?.decimals) || 0;
      holds.push({
        mint: info.mint,
        amount,
        decimals,
        ui: info.tokenAmount?.uiAmountString || formatAtoms(amount, decimals),
      });
      if (holds.length >= 40) break;
    }
  }
  return {
    address,
    lamports,
    sol: formatLamports(lamports),
    tokens: holds,
    tokensRead,
    recent: sigRows(signatures),
    via: via || "a public node",
  };
}

type RawBal = { accountIndex?: number; mint?: string; owner?: string; uiTokenAmount?: { amount?: string; decimals?: number } };

function bals(raw: unknown): RawBal[] {
  return Array.isArray(raw) ? (raw as RawBal[]) : [];
}

function accountKey(keys: unknown, index: number): string {
  if (!Array.isArray(keys)) return "";
  const row = keys[index];
  if (typeof row === "string") return row;
  if (row && typeof row === "object" && "pubkey" in row) return String((row as { pubkey?: string }).pubkey || "");
  return "";
}

function errLine(err: unknown): string {
  if (err == null) return "";
  const text = typeof err === "string" ? err : JSON.stringify(err);
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

export function parseTx(signature: string, result: unknown, via: string): TxTape {
  const empty: TxTape = {
    signature,
    found: false,
    slot: 0,
    time: null,
    feeLamports: 0,
    feeSol: "0",
    failed: false,
    err: "",
    sol: [],
    tokens: [],
    via: via || "a public node",
  };
  if (!result || typeof result !== "object") return empty;
  const tx = result as {
    slot?: number;
    blockTime?: number | null;
    meta?: { err?: unknown; fee?: number; preBalances?: number[]; postBalances?: number[]; preTokenBalances?: unknown; postTokenBalances?: unknown };
    transaction?: { message?: { accountKeys?: unknown } };
  };
  const keys = tx.transaction?.message?.accountKeys;
  const pre = tx.meta?.preBalances || [];
  const post = tx.meta?.postBalances || [];
  const sol: SolMove[] = [];
  const width = Math.max(pre.length, post.length);
  for (let i = 0; i < width; i++) {
    const delta = Math.trunc(Number(post[i] || 0) - Number(pre[i] || 0));
    if (!delta) continue;
    const address = accountKey(keys, i);
    if (!address) continue;
    sol.push({ address, lamports: delta, sol: formatLamports(delta, true) });
  }
  const before = new Map<string, RawBal>();
  for (const row of bals(tx.meta?.preTokenBalances)) {
    if (row.mint) before.set(`${row.accountIndex}:${row.mint}:${row.owner || ""}`, row);
  }
  const seen = new Set<string>();
  const tokens: TokenMove[] = [];
  const after = bals(tx.meta?.postTokenBalances);
  const all = [...bals(tx.meta?.preTokenBalances), ...after];
  for (const row of all) {
    if (!row.mint) continue;
    const key = `${row.accountIndex}:${row.mint}:${row.owner || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const preRow = before.get(key);
    const postRow = after.find((item) => `${item.accountIndex}:${item.mint}:${item.owner || ""}` === key);
    const decimals = Number(postRow?.uiTokenAmount?.decimals ?? preRow?.uiTokenAmount?.decimals) || 0;
    const from = preRow?.uiTokenAmount?.amount || "0";
    const to = postRow?.uiTokenAmount?.amount || "0";
    let delta: bigint;
    try {
      delta = BigInt(to) - BigInt(from);
    } catch {
      continue;
    }
    if (delta === 0n) continue;
    tokens.push({
      mint: row.mint,
      owner: row.owner || accountKey(keys, Number(row.accountIndex) || 0),
      delta: delta.toString(),
      ui: formatAtoms(delta.toString(), decimals, true),
    });
    if (tokens.length >= 40) break;
  }
  const fee = Number(tx.meta?.fee) || 0;
  return {
    signature,
    found: true,
    slot: Number(tx.slot) || 0,
    time: typeof tx.blockTime === "number" ? tx.blockTime : null,
    feeLamports: fee,
    feeSol: formatLamports(fee),
    failed: tx.meta?.err != null,
    err: errLine(tx.meta?.err),
    sol,
    tokens,
    via: via || "a public node",
  };
}

export function speakAccount(tape: AccountTape): string {
  const lines = [tape.address, `${tape.sol} SOL`];
  if (!tape.tokensRead) lines.push("Token accounts did not answer.");
  else if (!tape.tokens.length) lines.push("No token accounts.");
  else {
    for (const token of tape.tokens.slice(0, 12)) lines.push(`${token.ui}  ${token.mint}`);
    if (tape.tokens.length > 12) lines.push(`${tape.tokens.length - 12} more token accounts.`);
  }
  if (!tape.recent.length) lines.push("No recent signatures.");
  else for (const row of tape.recent.slice(0, 6)) lines.push(`${row.err ? "failed" : "landed"}  ${row.signature}`);
  lines.push(`Read from ${tape.via}. Nothing was signed.`);
  return lines.join("\n");
}

export function speakTx(tape: TxTape): string {
  if (!tape.found) return "That signature is not on the node that answered. Nothing was signed.";
  const lines = [tape.signature, `${tape.failed ? "Failed" : "Landed"}. Slot ${tape.slot}. Fee ${tape.feeSol} SOL.`];
  if (tape.err) lines.push(tape.err);
  if (!tape.sol.length && !tape.tokens.length) lines.push("No balance movement.");
  for (const row of tape.sol) lines.push(`${row.sol} SOL  ${row.address}`);
  for (const row of tape.tokens) lines.push(`${row.ui}  ${row.mint}  ${row.owner}`);
  lines.push(`Read from ${tape.via}. Nothing was signed.`);
  return lines.join("\n");
}
