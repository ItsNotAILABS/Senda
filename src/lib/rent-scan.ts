/** SOL locked in token accounts. Empty ones can close. Funded ones can give back only the surplus. The wallet signs. Senda does not. */

import { Buffer } from "buffer";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { excessLamports } from "@/lib/rent-floor";
import { broadcastSigned, chainRpc, confirmSig, requirePhantom } from "@/lib/phantom";

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const CLOSE_BATCH = 8;
const CLOSE_IX = 9;
const REVOKE_IX = 5;
/** WithdrawExcessLamports. One byte. The program leaves the live rent floor. */
const WITHDRAW_IX = 38;
const EXCESS_DUST = 5_000;
const EXCESS_SCAN = 40;
const WITHDRAW_BATCH = 6;

const TOKEN_PK = new PublicKey(TOKEN_PROGRAM);
const TOKEN_2022_PK = new PublicKey(TOKEN_2022);

export type EmptyRent = {
  pubkey: string;
  mint: string;
  program: typeof TOKEN_PROGRAM | typeof TOKEN_2022;
  lamports: number;
  /** This wallet is the close authority. */
  closable: boolean;
};

export type TokenApproval = {
  pubkey: string;
  mint: string;
  program: typeof TOKEN_PROGRAM | typeof TOKEN_2022;
  delegate: string;
  delegatedRaw: string;
  revocable: boolean;
};

export type RentScan = {
  spendableLamports: number;
  empty: EmptyRent[];
  approvals: TokenApproval[];
  /** An account came back owned by something other than Token or Token-2022. */
  ignored: boolean;
};

export type ExcessRent = {
  pubkey: string;
  mint: string;
  program: typeof TOKEN_PROGRAM | typeof TOKEN_2022;
  lamports: number;
  floor: number;
  excess: number;
};

type ParsedToken = {
  mint: string;
  owner: string;
  amount: string | null;
  delegate: string;
  delegatedRaw: string;
  closeAuthority: string | null;
};

type ChainAccount = {
  pubkey: string;
  lamports: number | null;
  programOwner: string;
  parsed: ParsedToken | null;
};

export function asSolanaAddress(value: string): string {
  try {
    return new PublicKey(value).toBase58();
  } catch {
    return "";
  }
}

/** Exact lamports, not a guessed rent-exempt minimum. */
export function formatSol(lamports: number): string {
  if (!Number.isSafeInteger(lamports) || lamports <= 0) return "0";
  const whole = Math.floor(lamports / 1_000_000_000);
  const frac = (lamports % 1_000_000_000).toString().padStart(9, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

/** Only these two program ids may receive a close, revoke, or excess withdraw. */
export function tokenProgramId(owner: string): PublicKey | null {
  if (owner === TOKEN_PROGRAM) return TOKEN_PK;
  if (owner === TOKEN_2022) return TOKEN_2022_PK;
  return null;
}

export async function scanRent(owner: string): Promise<RentScan> {
  const who = asSolanaAddress(owner);
  if (!who) throw new Error("Not a Solana address.");
  const [spendableRaw, classic, extra] = await Promise.all([
    chainRpc("getBalance", [who, { commitment: "confirmed" }]),
    chainRpc(
      "getTokenAccountsByOwner",
      [who, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed", commitment: "confirmed" }],
      true,
    ),
    chainRpc(
      "getTokenAccountsByOwner",
      [who, { programId: TOKEN_2022 }, { encoding: "jsonParsed", commitment: "confirmed" }],
      true,
    ),
  ]);
  const rows = [...listed(classic), ...listed(extra)];
  const seen = new Set<string>();
  const empty: EmptyRent[] = [];
  const approvals: TokenApproval[] = [];
  let ignored = false;
  const missing: ChainAccount[] = [];
  for (const row of rows) {
    if (!row.pubkey || seen.has(row.pubkey)) continue;
    seen.add(row.pubkey);
    if (!tokenProgramId(row.programOwner)) {
      if (row.programOwner) ignored = true;
      continue;
    }
    if (!row.parsed) {
      missing.push(row);
      continue;
    }
    pushClassified(who, row, empty, approvals);
  }
  if (missing.length) {
    const again = await readMany(missing.map((row) => row.pubkey));
    for (const row of again) {
      if (!tokenProgramId(row.programOwner)) {
        if (row.programOwner) ignored = true;
        continue;
      }
      if (!row.parsed) continue;
      pushClassified(who, row, empty, approvals);
    }
  }
  const needLamports = empty.filter((row) => row.lamports < 0);
  if (needLamports.length) {
    const filled = await readMany(needLamports.map((row) => row.pubkey));
    const byKey = new Map(filled.map((row) => [row.pubkey, row]));
    const unresolved: EmptyRent[] = [];
    for (let i = empty.length - 1; i >= 0; i -= 1) {
      if (empty[i].lamports >= 0) continue;
      const next = byKey.get(empty[i].pubkey);
      if (!next || !tokenProgramId(next.programOwner)) {
        if (next?.programOwner && !tokenProgramId(next.programOwner)) ignored = true;
        const pubkey = empty[i].pubkey;
        empty.splice(i, 1);
        for (let j = approvals.length - 1; j >= 0; j -= 1) {
          if (approvals[j].pubkey === pubkey) approvals.splice(j, 1);
        }
        continue;
      }
      if (next.lamports == null) unresolved.push(empty[i]);
      else empty[i].lamports = next.lamports;
    }
    if (unresolved.length) {
      const balances = await Promise.all(
        unresolved.map((row) =>
          chainRpc("getBalance", [row.pubkey, { commitment: "confirmed" }])
            .then(lamportsOf)
            .catch(() => -1),
        ),
      );
      unresolved.forEach((row, index) => {
        const n = balances[index];
        row.lamports = typeof n === "number" && n >= 0 ? n : -1;
      });
    }
  }
  empty.sort((a, b) => b.lamports - a.lamports);
  return { spendableLamports: lamportsOf(spendableRaw), empty, approvals, ignored };
}

/** Token accounts that still hold tokens and sit above the rent the chain quotes for their size. */
export async function scanExcess(owner: string): Promise<ExcessRent[]> {
  const who = asSolanaAddress(owner);
  if (!who) throw new Error("Not a Solana address.");
  const [classic, extra] = await Promise.all([
    chainRpc(
      "getTokenAccountsByOwner",
      [who, { programId: TOKEN_PROGRAM }, { encoding: "jsonParsed", commitment: "confirmed" }],
      true,
    ),
    chainRpc(
      "getTokenAccountsByOwner",
      [who, { programId: TOKEN_2022 }, { encoding: "jsonParsed", commitment: "confirmed" }],
      true,
    ),
  ]);
  const held: ChainAccount[] = [];
  const seen = new Set<string>();
  for (const row of [...listed(classic), ...listed(extra)]) {
    if (!row.pubkey || seen.has(row.pubkey) || !tokenProgramId(row.programOwner)) continue;
    if (!row.parsed || row.parsed.owner !== who || row.parsed.amount === "0" || row.parsed.amount == null) continue;
    seen.add(row.pubkey);
    held.push(row);
    if (held.length >= EXCESS_SCAN) break;
  }
  if (!held.length) return [];
  const sized = await accountSize(held.map((row) => row.pubkey));
  const spaces = [...new Set([...sized.values()].map((row) => row.space))];
  const floors = new Map<number, number>();
  await Promise.all(
    spaces.map(async (space) => {
      const floor = lamportsOf(await chainRpc("getMinimumBalanceForRentExemption", [space]));
      if (floor > 0) floors.set(space, floor);
    }),
  );
  const out: ExcessRent[] = [];
  for (const row of held) {
    const size = sized.get(row.pubkey);
    if (!size || !tokenProgramId(size.owner)) continue;
    const floor = floors.get(size.space);
    if (!floor) continue;
    const excess = excessLamports(size.lamports, floor);
    if (excess < EXCESS_DUST) continue;
    const program = size.owner === TOKEN_2022 ? TOKEN_2022 : TOKEN_PROGRAM;
    out.push({
      pubkey: row.pubkey,
      mint: row.parsed?.mint || "",
      program,
      lamports: size.lamports,
      floor,
      excess,
    });
  }
  out.sort((a, b) => b.excess - a.excess);
  return out;
}

/** Close instruction for accounts that are still empty and owned by Token or Token-2022. At most 8. */
export async function buildCloseTx(owner: string, pubkeys: string[]): Promise<Transaction> {
  const who = new PublicKey(mustSol(owner));
  const want = uniqueSol(pubkeys).slice(0, CLOSE_BATCH);
  const tx = new Transaction();
  tx.feePayer = who;
  tx.recentBlockhash = await latestBlockhash();
  if (!want.length) return tx;
  const rows = await readMany(want);
  for (const row of rows) {
    const ix = closeIx(who, row);
    if (ix) tx.add(ix);
  }
  return tx;
}

/** Revoke instruction. The program id is Token or Token-2022 only. */
export async function buildRevokeTx(owner: string, pubkey: string): Promise<Transaction> {
  const who = new PublicKey(mustSol(owner));
  const account = mustSol(pubkey);
  const [row] = await readMany([account]);
  const ix = revokeIx(who, row);
  if (!ix) throw new Error("No approval to revoke. Nothing was signed.");
  const tx = new Transaction();
  tx.feePayer = who;
  tx.recentBlockhash = await latestBlockhash();
  tx.add(ix);
  return tx;
}

export async function buildWithdrawTx(owner: string, pubkeys: string[]): Promise<Transaction> {
  const who = new PublicKey(mustSol(owner));
  const want = uniqueSol(pubkeys).slice(0, WITHDRAW_BATCH);
  const tx = new Transaction();
  tx.feePayer = who;
  tx.recentBlockhash = await latestBlockhash();
  const rows = await readMany(want);
  for (const row of rows) {
    const ix = withdrawIx(who, row);
    if (ix) tx.add(ix);
  }
  return tx;
}

/** The connected wallet signs. sign-and-send opens the extension in one step. */
function b58(bytes: Uint8Array): string {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros += 1;
  const digits = [0];
  for (let i = zeros; i < bytes.length; i += 1) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j += 1) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "1".repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i -= 1) out += alphabet[digits[i]];
  return out;
}

async function landTx(tx: Transaction): Promise<string> {
  const provider = await requirePhantom();
  if (provider.signAndSendTransaction) {
    const out = await provider.signAndSendTransaction(tx);
    const sig = out.signature;
    if (typeof sig === "string" && sig) return sig;
    if (sig instanceof Uint8Array && sig.length) return b58(sig);
    throw new Error("The wallet did not return a signature.");
  }
  if (!provider.signTransaction) throw new Error("This wallet cannot sign. Nothing was sent.");
  const signed = await provider.signTransaction(tx);
  return broadcastSigned(signed as Transaction);
}
export async function closeEmpty(owner: string, pubkeys: string[]): Promise<string> {
  let tx = await buildCloseTx(owner, pubkeys);
  if (!tx.instructions.length) throw new Error("Nothing empty to close. Nothing was signed.");
  const batch = uniqueSol(pubkeys).slice(0, CLOSE_BATCH);
  try {
    await simulateUnsigned(tx);
  } catch (err) {
    if (tx.instructions.length < 2) throw err;
    const keep: string[] = [];
    for (const pubkey of batch) {
      const one = await buildCloseTx(owner, [pubkey]);
      if (!one.instructions.length) continue;
      try {
        await simulateUnsigned(one);
        keep.push(pubkey);
      } catch {
        /* Leave this account out of the signature. */
      }
    }
    if (!keep.length)
      throw err instanceof Error
        ? err
        : new Error("The chain rejected the close. Nothing was signed.");
    tx = await buildCloseTx(owner, keep);
    if (!tx.instructions.length) throw new Error("Nothing empty to close. Nothing was signed.");
    await simulateUnsigned(tx);
  }
  tx.recentBlockhash = await latestBlockhash();
  const signature = await landTx(tx);
  try {
    await confirmSig(signature);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sent. Not confirmed.";
    throw new Error(msg);
  }
  return signature;
}

/** One signature clears one delegate. */
export async function revokeDelegate(owner: string, pubkey: string): Promise<string> {
  const tx = await buildRevokeTx(owner, pubkey);
  await simulateUnsigned(tx);
  tx.recentBlockhash = await latestBlockhash();
  const signature = await landTx(tx);
  try {
    await confirmSig(signature);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sent. Not confirmed.";
    throw new Error(msg);
  }
  return signature;
}

/** One signature. The token balance stays. Only lamports above the rent floor move. */
export async function withdrawExcess(owner: string, pubkeys: string[]): Promise<string> {
  let tx = await buildWithdrawTx(owner, pubkeys);
  if (!tx.instructions.length) throw new Error("No surplus to reclaim. Nothing was signed.");
  const batch = uniqueSol(pubkeys).slice(0, WITHDRAW_BATCH);
  try {
    await simulateUnsigned(tx);
  } catch (err) {
    if (tx.instructions.length < 2) throw err;
    const keep: string[] = [];
    for (const pubkey of batch) {
      const one = await buildWithdrawTx(owner, [pubkey]);
      if (!one.instructions.length) continue;
      try {
        await simulateUnsigned(one);
        keep.push(pubkey);
      } catch {
        /* This account is not above the floor, or the program refused it. */
      }
    }
    if (!keep.length)
      throw err instanceof Error
        ? err
        : new Error("The chain rejected the reclaim. Nothing was signed.");
    tx = await buildWithdrawTx(owner, keep);
    if (!tx.instructions.length) throw new Error("No surplus to reclaim. Nothing was signed.");
    await simulateUnsigned(tx);
  }
  tx.recentBlockhash = await latestBlockhash();
  const signature = await landTx(tx);
  try {
    await confirmSig(signature);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sent. Not confirmed.";
    throw new Error(msg);
  }
  return signature;
}

function mustSol(value: string): string {
  const address = asSolanaAddress(value);
  if (!address) throw new Error("Not a Solana address. Nothing was signed.");
  return address;
}

function uniqueSol(pubkeys: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const pubkey of pubkeys) {
    const address = asSolanaAddress(pubkey);
    if (!address || seen.has(address)) continue;
    seen.add(address);
    out.push(address);
  }
  return out;
}

function pushClassified(
  wallet: string,
  row: ChainAccount,
  empty: EmptyRent[],
  approvals: TokenApproval[],
) {
  const program = row.programOwner === TOKEN_2022 ? TOKEN_2022 : TOKEN_PROGRAM;
  const info = row.parsed;
  if (!info || info.owner !== wallet) return;
  if (info.amount === "0") {
    const authority = info.closeAuthority || info.owner;
    empty.push({
      pubkey: row.pubkey,
      mint: info.mint,
      program,
      lamports: row.lamports ?? -1,
      closable: authority === wallet,
    });
  }
  const delegated = safeBig(info.delegatedRaw);
  if (info.delegate || delegated > 0n) {
    approvals.push({
      pubkey: row.pubkey,
      mint: info.mint,
      program,
      delegate: info.delegate,
      delegatedRaw: info.delegatedRaw,
      revocable: info.owner === wallet,
    });
  }
}

function closeIx(who: PublicKey, row: ChainAccount | undefined): TransactionInstruction | null {
  if (!row) return null;
  const programId = tokenProgramId(row.programOwner);
  const info = row.parsed;
  if (!programId || !info) return null;
  if (info.owner !== who.toBase58()) return null;
  if (info.amount !== "0") return null;
  const authority = info.closeAuthority || info.owner;
  if (authority !== who.toBase58()) return null;
  let account: PublicKey;
  try {
    account = new PublicKey(row.pubkey);
  } catch {
    return null;
  }
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: account, isSigner: false, isWritable: true },
      { pubkey: who, isSigner: false, isWritable: true },
      { pubkey: who, isSigner: true, isWritable: false },
    ],
    data: ixData(CLOSE_IX),
  });
}

function withdrawIx(who: PublicKey, row: ChainAccount | undefined): TransactionInstruction | null {
  if (!row) return null;
  const programId = tokenProgramId(row.programOwner);
  const info = row.parsed;
  if (!programId || !info) return null;
  if (info.owner !== who.toBase58()) return null;
  if (info.amount === "0" || info.amount == null) return null;
  let account: PublicKey;
  try {
    account = new PublicKey(row.pubkey);
  } catch {
    return null;
  }
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: account, isSigner: false, isWritable: true },
      { pubkey: who, isSigner: false, isWritable: true },
      { pubkey: who, isSigner: true, isWritable: false },
    ],
    data: ixData(WITHDRAW_IX),
  });
}

function revokeIx(who: PublicKey, row: ChainAccount | undefined): TransactionInstruction | null {
  if (!row) return null;
  const programId = tokenProgramId(row.programOwner);
  const info = row.parsed;
  if (!programId || !info) return null;
  if (info.owner !== who.toBase58()) return null;
  const delegated = safeBig(info.delegatedRaw);
  if (!info.delegate && delegated <= 0n) return null;
  let account: PublicKey;
  try {
    account = new PublicKey(row.pubkey);
  } catch {
    return null;
  }
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: account, isSigner: false, isWritable: true },
      { pubkey: who, isSigner: true, isWritable: false },
    ],
    data: ixData(REVOKE_IX),
  });
}

function ixData(index: number): Buffer {
  const data = Buffer.alloc(1);
  data.writeUInt8(index, 0);
  return data;
}

async function latestBlockhash(): Promise<string> {
  const hash = (await chainRpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as {
    value?: { blockhash?: string };
  };
  if (!hash?.value?.blockhash) throw new Error("No blockhash. Nothing was signed.");
  return hash.value.blockhash;
}

async function simulateUnsigned(tx: Transaction): Promise<void> {
  const raw = Buffer.from(
    tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
  ).toString("base64");
  const result = (await chainRpc("simulateTransaction", [
    raw,
    { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "processed" },
  ])) as { value?: { err?: unknown; logs?: string[] } } | null;
  if (!result?.value) return;
  if (result.value.err) {
    const logs = (result.value.logs ?? [])
      .filter((line) => /error|failed|insufficient/i.test(line))
      .slice(-2)
      .join(" ");
    const detail = logs ? logs.slice(0, 180) : "The chain rejected it.";
    throw new Error(`${detail} Nothing was signed.`);
  }
}

async function accountSize(pubkeys: string[]): Promise<Map<string, { lamports: number; space: number; owner: string }>> {
  const map = new Map<string, { lamports: number; space: number; owner: string }>();
  for (let i = 0; i < pubkeys.length; i += 20) {
    const slice = pubkeys.slice(i, i + 20);
    const result = await chainRpc("getMultipleAccounts", [slice, { encoding: "base64", commitment: "confirmed" }]);
    const value = valueOf(result);
    const list = Array.isArray(value) ? value : [];
    slice.forEach((pubkey, index) => {
      const row = list[index] as { lamports?: unknown; owner?: unknown; space?: unknown; data?: unknown } | null;
      if (!row || typeof row !== "object") return;
      const lamports = typeof row.lamports === "number" && Number.isSafeInteger(row.lamports) ? row.lamports : -1;
      let space = typeof row.space === "number" && Number.isSafeInteger(row.space) ? row.space : 0;
      if (!space && Array.isArray(row.data) && typeof row.data[0] === "string") {
        space = Buffer.from(row.data[0], "base64").length;
      }
      const owner = typeof row.owner === "string" ? row.owner : "";
      if (lamports >= 0 && space > 0) map.set(pubkey, { lamports, space, owner });
    });
  }
  return map;
}

async function readMany(pubkeys: string[]): Promise<ChainAccount[]> {
  if (!pubkeys.length) return [];
  const result = await chainRpc("getMultipleAccounts", [
    pubkeys,
    { encoding: "jsonParsed", commitment: "confirmed" },
  ]);
  const value = valueOf(result);
  const list = Array.isArray(value) ? value : [];
  return pubkeys.map((pubkey, index) => normalize(pubkey, list[index]));
}

function listed(result: unknown): ChainAccount[] {
  const value = valueOf(result);
  if (!Array.isArray(value)) throw new Error("The chain did not return token accounts.");
  const out: ChainAccount[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as { pubkey?: unknown; account?: unknown };
    const pubkey = typeof row.pubkey === "string" ? row.pubkey : "";
    if (!pubkey) continue;
    out.push(normalize(pubkey, row.account));
  }
  return out;
}

function normalize(pubkey: string, account: unknown): ChainAccount {
  const row =
    account && typeof account === "object"
      ? (account as { lamports?: unknown; owner?: unknown; data?: unknown })
      : null;
  return {
    pubkey,
    lamports:
      typeof row?.lamports === "number" && Number.isSafeInteger(row.lamports) ? row.lamports : null,
    programOwner: typeof row?.owner === "string" ? row.owner : "",
    parsed: parseToken(row?.data),
  };
}

function parseToken(data: unknown): ParsedToken | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const parsed = (data as { parsed?: unknown }).parsed;
  if (!parsed || typeof parsed !== "object") return null;
  const body = parsed as { type?: unknown; info?: unknown };
  if (body.type !== "account" || !body.info || typeof body.info !== "object") return null;
  const info = body.info as {
    mint?: unknown;
    owner?: unknown;
    delegate?: unknown;
    closeAuthority?: unknown;
    tokenAmount?: { amount?: unknown } | null;
    delegatedAmount?: { amount?: unknown } | string | number | null;
  };
  const mint = typeof info.mint === "string" ? info.mint : "";
  const owner = typeof info.owner === "string" ? info.owner : "";
  if (!mint || !owner) return null;
  return {
    mint,
    owner,
    amount: rawAmount(info.tokenAmount?.amount),
    delegate: typeof info.delegate === "string" ? info.delegate : "",
    delegatedRaw: delegatedAmount(info.delegatedAmount),
    closeAuthority:
      typeof info.closeAuthority === "string" && info.closeAuthority ? info.closeAuthority : null,
  };
}

function rawAmount(value: unknown): string | null {
  if (typeof value === "string" && /^\d+$/.test(value)) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return String(value);
  return null;
}

function delegatedAmount(value: unknown): string {
  if (typeof value === "string" && /^\d+$/.test(value)) return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return String(value);
  if (value && typeof value === "object" && "amount" in value) return rawAmount((value as { amount?: unknown }).amount) || "0";
  return "0";
}

function safeBig(value: string): bigint {
  try {
    return BigInt(value || "0");
  } catch {
    return 0n;
  }
}

function valueOf(result: unknown): unknown {
  if (result && typeof result === "object" && "value" in result)
    return (result as { value: unknown }).value;
  return result;
}

function lamportsOf(result: unknown): number {
  const value = valueOf(result);
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) return Math.floor(value);
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return 0;
}
