/**
 * Pay a Solana address in USDC. The wallet signs. Senda does not hold the key.
 * This is the spend a merchant on Solana can clear. It is not a Visa number.
 */

import { Buffer } from "buffer";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { signAndBroadcast, signCovered, rpc as chainRpc } from "@/lib/phantom";
import { coverUsdc } from "@/lib/send-cover";
import { ensureFeeSol } from "@/lib/jup-sign";
import { spendCap } from "@/lib/spend-cap";
import { fileFill } from "@/lib/trade-log";
import { addressRisk, rememberPayee } from "@/lib/address-risk";
import { priorityIx, slotHash } from "@/lib/slot";
import { isUsdcMintAccount, noteSkippedFee, recordTake, SEND_FEE_BPS, sendCut, usdcFeeAccount } from "@/lib/desk-fee";
import { requireFunds } from "@/lib/passport";

const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022 = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const SYSTEM = new PublicKey("11111111111111111111111111111111");
export const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

/** A Solana Pay request. The recipient's wallet asks to sign. Senda never sees the key. */
export function usdcPayLink(to: string, usd: number, memo: string): string {
  const amount = (Math.round(usd * 100) / 100).toFixed(2);
  const q = new URLSearchParams({
    amount,
    "spl-token": USDC_MINT.toBase58(),
    memo: memo.slice(0, 80),
  });
  return `solana:${to.trim()}?${q.toString()}`;
}

function cleanAddr(raw: string): string {
  return raw.replace(/\s+/g, "");
}

function rpc(method: string, params: unknown[]): Promise<unknown> {
  return chainRpc(method, params);
}

let lastBuild = 0;
let coverDead = false;

/** Milliseconds to assemble the last transfer, before the wallet opened. */
export function lastBuildMs(): number {
  return lastBuild;
}

/** Fetch the blockhash before the tap, so the tap is not waiting on it. */
export function warmSend(): void {
  void blockhash().catch(() => undefined);
}

function ata(owner: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBuffer(), TOKEN.toBuffer(), USDC_MINT.toBuffer()],
    ATA_PROGRAM,
  )[0];
}

function u64(amount: bigint): Uint8Array {
  const d = new Uint8Array(9);
  d[0] = 3;
  new DataView(d.buffer).setBigUint64(1, amount, true);
  return d;
}

function checkedData(amount: bigint, decimals: number): Uint8Array {
  const d = new Uint8Array(10);
  d[0] = 12;
  new DataView(d.buffer).setBigUint64(1, amount, true);
  d[9] = decimals;
  return d;
}

const HOOK = 14;
const NON_TRANSFERABLE = 9;

type MintRead = { program: PublicKey; decimals: number };

async function readMint(mint: PublicKey): Promise<MintRead> {
  const info = (await rpc("getAccountInfo", [mint.toBase58(), { encoding: "base64" }])) as {
    value?: { owner?: string; data?: [string, string] } | null;
  };
  const row = info?.value;
  if (!row?.owner || !row.data?.[0]) throw new Error("That mint is not on this chain.");
  const program = row.owner === TOKEN_2022.toBase58() ? TOKEN_2022 : row.owner === TOKEN.toBase58() ? TOKEN : null;
  if (!program) throw new Error("That mint is not a token this desk can send.");
  const raw = Buffer.from(row.data[0], "base64");
  if (raw.length < 45) throw new Error("That mint could not be read.");
  if (program.equals(TOKEN_2022) && raw.length > 166) {
    const tlv = raw.subarray(166);
    let i = 0;
    while (i + 4 <= tlv.length) {
      const kind = tlv.readUInt16LE(i);
      const len = tlv.readUInt16LE(i + 2);
      if (kind === NON_TRANSFERABLE) throw new Error("This token cannot be transferred. Nothing was signed.");
      if (kind === HOOK) throw new Error("This token has a transfer hook. A plain send cannot include it, so nothing was signed.");
      const next = i + 4 + len;
      if (next <= i || next > tlv.length) break;
      i = next;
    }
  }
  return { program, decimals: raw[44] };
}

async function solBalance(owner: PublicKey): Promise<number> {
  const bal = (await rpc("getBalance", [owner.toBase58()])) as { value?: number };
  return bal?.value ?? 0;
}

let priority = 5_000;

async function blockhash(): Promise<string> {
  const row = await slotHash(rpc);
  priority = row.microLamports;
  return row.hash;
}

function priced(ix: TransactionInstruction[]): TransactionInstruction[] {
  return [priorityIx(priority), ...ix];
}

async function accountExists(address: PublicKey): Promise<boolean> {
  const result = (await rpc("getAccountInfo", [address.toBase58(), { encoding: "base64" }])) as { value?: unknown };
  return Boolean(result?.value);
}

/** USDC from the connected wallet to `to`. Memo carries the reference Solana Pay uses. */
export async function payUsdc(input: { owner: string; to: string; usd: number; memo?: string; deskFee?: boolean }): Promise<{ signature: string; reference: string; feeUsd: number }> {
  requireFunds();
  if (!isVaultReturn(input.owner, input.to)) refuseVaultAddress(input.owner);
  const risk = addressRisk(input.to);
  if (risk.stop) throw new Error(risk.line);
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd > 0)) throw new Error("Enter an amount.");
  const cap = spendCap();
  if (usd > cap) throw new Error(`That is over the spend cap of ${cap}. Raise it on the wallet, or send less.`);
  let to: PublicKey;
  let owner: PublicKey;
  try {
    owner = new PublicKey(input.owner);
    to = new PublicKey(cleanAddr(input.to));
  } catch {
    throw new Error("That is not a Solana address.");
  }
  if (owner.equals(to)) throw new Error("Pay someone else.");
  const feeUsd = input.deskFee === false ? 0 : sendCut(usd).usd;
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  let signature = "";
  let reference = "";
  let charged = 0;
  if (!coverDead) {
    try {
      const [covered] = await Promise.all([
        coverUsdc({ data: { owner: owner.toBase58(), to: to.toBase58(), usd, memo: input.memo, deskFee: feeUsd > 0 } }),
        ensureFeeSol(owner.toBase58(), { needLamports: 4_000_000, reserveRaw: Math.round(usd * 1_000_000) }),
      ]);
      lastBuild = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
      signature = await signCovered(covered.tx);
      reference = covered.reference;
      charged = covered.feeUsd;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (!/cover is empty|used up|needs a little SOL|no book to store|ENOENT|EACCES|EPERM|EROFS|no such file|read-only|mkdir /i.test(msg)) throw error;
      coverDead = true;
    }
  }
  if (!signature) {
    const paid = await payToken({ owner: input.owner, to: input.to, mint: USDC_MINT.toBase58(), symbol: "USDC", amount: usd, decimals: 6, quiet: true, feeUsd });
    signature = paid.signature;
    charged = paid.feeUsd;
  }
  fileFill({ owner: input.owner, symbol: "USDC", side: "send", usd, mint: USDC_MINT.toBase58(), signature, to: input.to, paidAsset: "USDC", paidUi: usd });
  if (charged > 0) recordTake({ at: Date.now(), lane: "send", bps: SEND_FEE_BPS, usd: charged, signature });
  rememberPayee(input.to);
  return { signature, reference, feeUsd: charged };
}

/** An SPL the wallet already holds. Decimals default to 6. The mint's own program signs the move, so Cash and USDT leave the same way USDC does. */
export async function payToken(input: { owner: string; to: string; mint: string; symbol: string; amount: number; decimals?: number; quiet?: boolean; feeUsd?: number }): Promise<{ signature: string; feeUsd: number }> {
  requireFunds();
  const risk = addressRisk(input.to);
  if (risk.stop) throw new Error(risk.line);
  if (!(input.amount > 0)) throw new Error("Enter an amount.");
  let to: PublicKey;
  let owner: PublicKey;
  let mint: PublicKey;
  try {
    owner = new PublicKey(input.owner);
    to = new PublicKey(cleanAddr(input.to));
    mint = new PublicKey(input.mint);
  } catch {
    throw new Error("That is not a Solana address.");
  }
  if (owner.equals(to)) throw new Error("Pay someone else.");
  const programOf = (program: PublicKey) => PublicKey.findProgramAddressSync([owner.toBuffer(), program.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];
  const destOf = (program: PublicKey) => PublicKey.findProgramAddressSync([to.toBuffer(), program.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const mintInfo = await readMint(mint);
  const decimals = mintInfo.decimals;
  const scale = 10 ** decimals;
  const amount = Math.round(input.amount * scale) / scale;
  const program = mintInfo.program;
  const source = programOf(program);
  const dest = destOf(program);
  const [sourceOn, destOn, hash, lamports] = await Promise.all([
    accountExists(source),
    accountExists(dest),
    blockhash(),
    solBalance(owner),
  ]);
  lastBuild = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
  if (!sourceOn) throw new Error(`This wallet has no ${input.symbol}.`);
  const rent = destOn ? 5_000 : 2_100_000;
  if (lamports < rent) {
    throw new Error(destOn
      ? "This wallet needs a little SOL for the network fee. Nothing was signed."
      : "The receiver has no token account yet. This wallet needs about 0.003 SOL to open it. Nothing was signed.");
  }
  const raw = BigInt(Math.round(amount * scale));
  const ix: TransactionInstruction[] = [];
  if (!destOn) {
    ix.push(
      new TransactionInstruction({
        programId: ATA_PROGRAM,
        keys: [
          { pubkey: owner, isSigner: true, isWritable: true },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: to, isSigner: false, isWritable: false },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: SYSTEM, isSigner: false, isWritable: false },
          { pubkey: program, isSigner: false, isWritable: false },
        ],
        data: Buffer.alloc(0),
      }),
    );
  }
  ix.push(
    new TransactionInstruction({
      programId: program,
      keys: [
        { pubkey: source, isSigner: false, isWritable: true },
        { pubkey: mint, isSigner: false, isWritable: false },
        { pubkey: dest, isSigner: false, isWritable: true },
        { pubkey: owner, isSigner: true, isWritable: false },
      ],
      data: Buffer.from(checkedData(raw, decimals)),
    }),
  );
  let taken = 0;
  if (input.feeUsd && input.feeUsd > 0 && mint.equals(USDC_MINT)) {
    const acct = usdcFeeAccount();
    try {
      const feeDest = new PublicKey(acct);
      const info = (await rpc("getAccountInfo", [feeDest.toBase58(), { encoding: "base64" }])) as {
        value?: { owner?: string; data?: [string, string] } | null;
      };
      const row = info?.value;
      if (!feeDest.equals(dest) && row && isUsdcMintAccount(row.owner || "", row.data?.[0] || "")) {
        taken = input.feeUsd;
        ix.push(
          new TransactionInstruction({
            programId: program,
            keys: [
              { pubkey: source, isSigner: false, isWritable: true },
              { pubkey: feeDest, isSigner: false, isWritable: true },
              { pubkey: owner, isSigner: true, isWritable: false },
            ],
            data: Buffer.from(u64(BigInt(Math.round(taken * 1_000_000)))),
          }),
        );
      } else {
        noteSkippedFee(row ? "the fee address is not a USDC token account, so the send went without it" : "the fee USDC account is not open, so the send went without it");
      }
    } catch (error) {
      noteSkippedFee(error instanceof Error ? error.message : "the fee account could not be read");
    }
  }
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = hash;
  tx.add(...priced(ix));
  const signature = await signAndBroadcast(tx);
  if (!input.quiet) fileFill({ owner: input.owner, symbol: input.symbol, side: "send", usd: amount, mint: input.mint, signature, to: input.to, paidAsset: input.symbol, paidUi: amount });
  rememberPayee(input.to);
  return { signature, feeUsd: taken };
}

/** SOL from the connected wallet. Phantom signs. Senda does not hold the key. */
export async function paySol(input: { owner: string; to: string; sol: number }): Promise<string> {
  requireFunds();
  if (!isVaultReturn(input.owner, input.to)) refuseVaultAddress(input.owner);
  const risk = addressRisk(input.to);
  if (risk.stop) throw new Error(risk.line);
  if (!(input.sol > 0)) throw new Error("Enter an amount.");
  let owner: PublicKey;
  let to: PublicKey;
  try {
    owner = new PublicKey(input.owner);
    to = new PublicKey(cleanAddr(input.to));
  } catch {
    throw new Error("That is not a Solana address.");
  }
  if (owner.equals(to)) throw new Error("Pay someone else.");
  const lamports = Math.round(input.sol * 1_000_000_000);
  if (lamports < 1) throw new Error("Enter an amount.");
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const [, hash] = await Promise.all([
    ensureFeeSol(owner.toBase58(), { needLamports: lamports + 20_000 }),
    blockhash(),
  ]);
  lastBuild = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = hash;
  tx.add(priorityIx(priority), SystemProgram.transfer({ fromPubkey: owner, toPubkey: to, lamports }));
  const signature = await signAndBroadcast(tx);
  fileFill({
    owner: input.owner,
    symbol: "SOL",
    side: "send",
    usd: 0,
    paidUi: input.sol,
    paidAsset: "SOL",
    mint: "So11111111111111111111111111111111111111112",
    signature,
    to: input.to,
  });
  rememberPayee(input.to);
  return signature;
}

/** Several USDC payments in one signature. */
export async function payBatch(input: { owner: string; rows: { to: string; usd: number; memo?: string }[] }): Promise<string> {
  requireFunds();
  const rows = input.rows
    .map((row) => ({ to: row.to.trim(), usd: Math.round(row.usd * 1_000_000) / 1_000_000, memo: row.memo }))
    .filter((row) => row.to && row.usd >= 0.001);
  if (rows.length < 2) throw new Error("Add at least two payments.");
  if (rows.length > 6) throw new Error("Six payments fit in one signature. Send the rest after.");
  for (const row of rows) {
    const risk = addressRisk(row.to);
    if (risk.stop) throw new Error(risk.line);
  }
  const sum = rows.reduce((n, row) => n + row.usd, 0);
  const cap = spendCap();
  if (sum > cap) throw new Error(`That is over the spend cap of ${cap}. Raise it on the wallet, or send less.`);
  let owner: PublicKey;
  try {
    owner = new PublicKey(input.owner);
  } catch {
    throw new Error("That is not a Solana address.");
  }
  const source = ata(owner);
  if (!(await accountExists(source))) throw new Error("This wallet has no USDC account.");
  const ix: TransactionInstruction[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    let to: PublicKey;
    try {
      to = new PublicKey(row.to);
    } catch {
      throw new Error("One of those addresses is not Solana.");
    }
    if (owner.equals(to)) throw new Error("Pay someone else.");
    if (seen.has(to.toBase58())) throw new Error("That address is already in this batch.");
    seen.add(to.toBase58());
    const dest = ata(to);
    if (!(await accountExists(dest))) {
      ix.push(
        new TransactionInstruction({
          programId: ATA_PROGRAM,
          keys: [
            { pubkey: owner, isSigner: true, isWritable: true },
            { pubkey: dest, isSigner: false, isWritable: true },
            { pubkey: to, isSigner: false, isWritable: false },
            { pubkey: USDC_MINT, isSigner: false, isWritable: false },
            { pubkey: SYSTEM, isSigner: false, isWritable: false },
            { pubkey: TOKEN, isSigner: false, isWritable: false },
          ],
          data: Buffer.alloc(0),
        }),
      );
    }
    ix.push(
      new TransactionInstruction({
        programId: TOKEN,
        keys: [
          { pubkey: source, isSigner: false, isWritable: true },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: owner, isSigner: true, isWritable: false },
        ],
        data: Buffer.from(u64(BigInt(Math.round(row.usd * 1_000_000)))),
      }),
    );
  }
  const memo = rows.map((row) => row.memo).find((row) => row);
  if (memo) {
    ix.push(
      new TransactionInstruction({
        programId: MEMO,
        keys: [{ pubkey: owner, isSigner: true, isWritable: false }],
        data: Buffer.from(new TextEncoder().encode(memo.slice(0, 200))),
      }),
    );
  }
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = await blockhash();
  tx.add(...priced(ix));
  const signature = await signAndBroadcast(tx);
  fileFill({ owner: input.owner, symbol: "USDC", side: "send", usd: sum, mint: USDC_MINT.toBase58(), signature });
  for (const row of rows) rememberPayee(row.to);
  return signature;
}

/** A classic SPL token, not Token-2022, to another address. The wallet signs. */
export async function payMint(input: { owner: string; to: string; mint: string; ui: number; decimals: number; usd?: number }): Promise<string> {
  requireFunds();
  const risk = addressRisk(input.to);
  if (risk.stop) throw new Error(risk.line);
  if (!(input.ui > 0)) throw new Error("Enter an amount.");
  let owner: PublicKey;
  let to: PublicKey;
  let mint: PublicKey;
  try {
    owner = new PublicKey(input.owner);
    to = new PublicKey(cleanAddr(input.to));
    mint = new PublicKey(input.mint);
  } catch {
    throw new Error("That is not a Solana address.");
  }
  if (owner.equals(to)) throw new Error("Send it to a different wallet.");
  const done = await payToken({ owner: input.owner, to: input.to, mint: input.mint, symbol: "SPL", amount: input.ui, quiet: true });
  fileFill({ owner: input.owner, symbol: "SPL", side: "send", usd: input.usd || 0, mint: input.mint, signature: done.signature });
  return done.signature;
}

export type TransferRequest = {
  recipient: string;
  amount?: number;
  splToken?: string;
  reference: string[];
  label?: string;
  message?: string;
  memo?: string;
};

/** solana:<wallet>?amount&spl-token&reference&label&message&memo. */
export function transferRequest(input: {
  recipient: string;
  amount?: number;
  splToken?: string;
  reference?: string | string[];
  label?: string;
  message?: string;
  memo?: string;
}): string {
  const recipient = new PublicKey(input.recipient).toBase58();
  const q = new URLSearchParams();
  if (input.amount && input.amount > 0) q.set("amount", String(input.amount));
  if (input.splToken) q.set("spl-token", input.splToken);
  const refs = input.reference == null ? [] : Array.isArray(input.reference) ? input.reference : [input.reference];
  for (const ref of refs) if (ref) q.append("reference", ref);
  if (input.label) q.set("label", input.label);
  if (input.message) q.set("message", input.message);
  if (input.memo) q.set("memo", input.memo);
  const query = q.toString();
  return query ? `solana:${recipient}?${query}` : `solana:${recipient}`;
}

export function parseTransfer(raw: string): TransferRequest | { error: string } {
  const text = raw.trim();
  if (!text.toLowerCase().startsWith("solana:")) {
    try {
      return { recipient: new PublicKey(text).toBase58(), reference: [] };
    } catch {
      return { error: "That QR is not a Solana address or a solana: link." };
    }
  }
  try {
    const body = text.slice(text.indexOf(":") + 1);
    const cut = body.indexOf("?");
    const recipient = new PublicKey(cut < 0 ? body : body.slice(0, cut)).toBase58();
    const q = new URLSearchParams(cut < 0 ? "" : body.slice(cut + 1));
    const amount = Number(q.get("amount") || "");
    return {
      recipient,
      amount: amount > 0 ? amount : undefined,
      splToken: q.get("spl-token") || undefined,
      reference: q.getAll("reference"),
      label: q.get("label") || undefined,
      message: q.get("message") || undefined,
      memo: q.get("memo") || undefined,
    };
  } catch {
    return { error: "Could not read that link." };
  }
}

/** Same seed, same reference address. The chain can be searched for it. */
export function payReference(seed: string): string {
  const raw = new TextEncoder().encode(`senda-ref:${seed}`);
  const buf = new Uint8Array(32);
  for (let n = 0; n < 255; n += 1) {
    buf.fill(n);
    for (let i = 0; i < raw.length; i += 1) buf[i % 32] ^= raw[i];
    buf[31] = n;
    try {
      return new PublicKey(buf).toBase58();
    } catch {
      /* not on the curve */
    }
  }
  throw new Error("Could not make a reference.");
}

/** A signature that named this reference, if one has landed. */
export async function findPay(reference: string): Promise<string | null> {
  const rows = (await rpc("getSignaturesForAddress", [reference, { limit: 1 }])) as Array<{ signature?: string }> | null;
  return rows?.[0]?.signature || null;
}
