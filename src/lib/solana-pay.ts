/**
 * Pay a Solana address in USDC. The wallet signs. Senda does not hold the key.
 * This is the spend a merchant on Solana can clear. It is not a Visa number.
 */

import { Buffer } from "buffer";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { requirePhantom, signAndBroadcast, signCovered, rpc as chainRpc } from "@/lib/phantom";
import { checkSendRecovery, journaledSend, markNotBroadcast, SendOutcomeUncertain } from "@/lib/journaled-send.mjs";
import { ataCreateIdempotentData, firstSignatureFromWire, transferCheckedData } from "@/lib/spl-instructions.mjs";
import { buildUsdcPayLink } from "@/lib/solana-pay-request.mjs";
import { findVerifiedUsdcRequestPayment } from "@/lib/solana-pay-request-lookup.mjs";
import { assertCents, centsToDecimalString, centsToUsdcRaw, USDC_DECIMALS } from "@/lib/usdc-amount.mjs";
import { assertNoPendingDuplicate } from "@/lib/tx-journal.mjs";
import { withWalletExecutionLock } from "@/lib/wallet-execution-lock.mjs";
import { coverUsdc } from "@/lib/send-cover";
import { ensureFeeSol } from "@/lib/jup-sign";
import { spendCap } from "@/lib/spend-cap";
import { fileFill } from "@/lib/trade-log";
import { addressRisk, rememberPayee } from "@/lib/address-risk";
import { priorityIx, slotHash } from "@/lib/slot";
import { isVaultReturn, refuseVaultAddress } from "@/lib/vault-park";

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

/** Request a newly referenced Solana Pay transfer; no signer or network access. */
export function usdcPayRequest(to: string, cents: number, memo: string): { url: string; reference: string } {
  const recipient = new PublicKey(to.trim()).toBase58();
  const reference = Keypair.generate().publicKey.toBase58();
  return { url: buildUsdcPayLink({ to: recipient, cents, memo, reference, mint: USDC_MINT.toBase58() }), reference };
}

export function findReferencedUsdcPayment(to: string, cents: number, reference: string) {
  return findVerifiedUsdcRequestPayment(rpc, {
    recipient: new PublicKey(to.trim()).toBase58(),
    cents: assertCents(cents),
    recipientAta: ata(new PublicKey(to.trim())).toBase58(),
    reference: new PublicKey(reference).toBase58(),
    mint: USDC_MINT.toBase58(),
  });
}

/** Amountless SOL / native USDC links support the existing table and clearing QR flows. */
export function assetPayLink(asset: "USDC" | "SOL", to: string, amount: number, memo: string): string {
  if (asset !== "USDC" && asset !== "SOL") throw new Error("Unsupported payment asset.");
  if (!Number.isFinite(amount) || amount < 0) throw new Error("Invalid payment amount.");
  return transferRequest({ recipient: to, amount, splToken: asset === "USDC" ? USDC_MINT.toBase58() : undefined,
    memo: memo.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 80) });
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

/**
 * Journaled, exact-cent friend send. Kept separate from generic/sponsored rails so a
 * recovery fix does not change their fee, fallback or wallet behavior.
 */
export async function payFriendUsdc(input: { owner: string; to: string; cents: number; memo?: string }): Promise<{ signature: string }> {
  let owner: PublicKey;
  let destOwner: PublicKey;
  let raw: bigint;
  let storage: Storage;
  let cents: number;
  try {
    owner = new PublicKey(input.owner);
    destOwner = new PublicKey(cleanAddr(input.to));
    cents = assertCents(input.cents);
    if (owner.equals(destOwner)) throw new Error("Pay someone else.");
    if (!isVaultReturn(owner.toBase58(), destOwner.toBase58())) refuseVaultAddress(owner.toBase58());
    const risk = addressRisk(destOwner.toBase58());
    if (risk.stop) throw new Error(risk.line);
    const capCents = Math.floor(spendCap() * 100);
    if (!Number.isSafeInteger(capCents) || cents > capCents) throw new Error("That is over the spend cap. Send less.");
    raw = centsToUsdcRaw(cents);
    storage = window.localStorage;
  } catch (error) { throw markNotBroadcast(error); }

  return withWalletExecutionLock(owner.toBase58(), async () => {
    const draft = { owner: owner.toBase58(), kind: "send" as const, asset: "USDC", destination: destOwner.toBase58(), amountRaw: raw.toString() };
    try { assertNoPendingDuplicate(storage, draft); }
    catch (error) { throw new SendOutcomeUncertain(error instanceof Error ? error.message : "Could not verify the recovery journal."); }

    let tx: Transaction;
    let expiry: number;
    let wallet: Awaited<ReturnType<typeof requirePhantom>>;
    try {
      wallet = await requirePhantom();
      if (typeof wallet.signTransaction !== "function") throw new Error("Connect a wallet that can sign without automatically broadcasting. Nothing was sent.");
      if (!wallet.publicKey || wallet.publicKey.toString() !== owner.toBase58()) throw new Error("The connected wallet changed. Reconnect the original wallet.");
      const latest = await slotHash(rpc);
      expiry = latest.lastValidBlockHeight;
      if (!Number.isSafeInteger(expiry) || expiry <= 0) throw new Error("Could not verify the signing window.");
      tx = new Transaction({ feePayer: owner, blockhash: latest.hash, lastValidBlockHeight: expiry });
      const from = ata(owner);
      const to = ata(destOwner);
      tx.add(
        priorityIx(latest.microLamports),
        new TransactionInstruction({ programId: ATA_PROGRAM, keys: [
          { pubkey: owner, isSigner: true, isWritable: true },
          { pubkey: to, isSigner: false, isWritable: true },
          { pubkey: destOwner, isSigner: false, isWritable: false },
          { pubkey: USDC_MINT, isSigner: false, isWritable: false },
          { pubkey: SYSTEM, isSigner: false, isWritable: false },
          { pubkey: TOKEN, isSigner: false, isWritable: false },
        ], data: Buffer.from(ataCreateIdempotentData()) }),
        new TransactionInstruction({ programId: TOKEN, keys: [
          { pubkey: from, isSigner: false, isWritable: true },
          { pubkey: USDC_MINT, isSigner: false, isWritable: false },
          { pubkey: to, isSigner: false, isWritable: true },
          { pubkey: owner, isSigner: true, isWritable: false },
        ], data: Buffer.from(transferCheckedData(raw, USDC_DECIMALS)) }),
      );
      const memo = (input.memo ?? `Senda USDC ${centsToDecimalString(cents)}`).replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 80);
      if (memo) tx.add(new TransactionInstruction({
        programId: MEMO, keys: [{ pubkey: owner, isSigner: true, isWritable: false }], data: Buffer.from(memo, "utf8"),
      }));
    } catch (error) { throw markNotBroadcast(error); }

    const result = await journaledSend({
      storage, draft: { ...draft, lastValidBlockHeight: expiry }, rpc,
      sign: async () => {
        try {
          const expected = Buffer.from(tx.serializeMessage());
          const signed = await wallet.signTransaction(tx);
          const wire = Buffer.from(signed.serialize());
          // Bind the original owner, amount, destination and blockhash to the signed bytes.
          if (!Buffer.from(Transaction.from(wire).serializeMessage()).equals(expected)) {
            throw new Error("The wallet changed the reviewed transfer. Nothing was sent.");
          }
          return { mode: "signed", raw: wire, signature: firstSignatureFromWire(wire) };
        } catch (error) { throw markNotBroadcast(error); }
      },
      preflight: async (wire) => {
        const result = await rpc("simulateTransaction", [Buffer.from(wire).toString("base64"), {
          encoding: "base64", sigVerify: true, commitment: "processed",
        }]) as { value?: { err?: unknown } } | null;
        if (result?.value?.err !== null) throw new Error("The signed transfer did not pass simulation. Nothing was sent.");
      },
      send: async (wire) => {
        const signature = await rpc("sendTransaction", [Buffer.from(wire).toString("base64"), { encoding: "base64", skipPreflight: false }]);
        if (typeof signature !== "string") throw new Error("No transaction ID returned.");
        return signature;
      },
    });
    // Recording ancillary UI state is not authorization to re-send a confirmed transfer.
    try {
      fileFill({ owner: draft.owner, symbol: "USDC", side: "send", usd: cents / 100, mint: USDC_MINT.toBase58(), signature: result.signature });
      rememberPayee(draft.destination);
    } catch { /* journal already contains confirmation evidence */ }
    return result;
  });
}

export function checkUsdcSendRecovery(owner: string, signature: string | null) {
  return checkSendRecovery({ owner, signature, rpc, storage: window.localStorage });
}

/** USDC from the connected wallet to `to`. Memo carries the reference Solana Pay uses. */
export async function payUsdc(input: { owner: string; to: string; usd: number; memo?: string; deskFee?: boolean }): Promise<{ signature: string; reference: string; feeUsd: number }> {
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
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  let signature = "";
  let reference = "";
  if (!coverDead) {
    try {
      const [covered] = await Promise.all([
        coverUsdc({ data: { owner: owner.toBase58(), to: to.toBase58(), usd, memo: input.memo, deskFee: input.deskFee } }),
        ensureFeeSol(owner.toBase58(), { needLamports: 4_000_000, reserveRaw: Math.round(usd * 1_000_000) }),
      ]);
      lastBuild = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
      signature = await signCovered(covered.tx);
      reference = covered.reference;
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (!/cover is empty|used up|needs a little SOL|ENOENT|EACCES|EPERM|EROFS|no such file|read-only/i.test(msg)) throw error;
      coverDead = true;
    }
  }
  if (!signature) {
    const paid = await payToken({ owner: input.owner, to: input.to, mint: USDC_MINT.toBase58(), symbol: "USDC", amount: usd, decimals: 6, quiet: true });
    signature = paid.signature;
  }
  fileFill({ owner: input.owner, symbol: "USDC", side: "send", usd, mint: USDC_MINT.toBase58(), signature });
  rememberPayee(input.to);
  return { signature, reference, feeUsd: 0 };
}

/** An SPL the wallet already holds. Decimals default to 6. The mint's own program signs the move, so Cash and USDT leave the same way USDC does. */
export async function payToken(input: { owner: string; to: string; mint: string; symbol: string; amount: number; decimals?: number; quiet?: boolean }): Promise<{ signature: string }> {
  const risk = addressRisk(input.to);
  if (risk.stop) throw new Error(risk.line);
  const decimals = input.decimals ?? 6;
  const scale = 10 ** decimals;
  const amount = Math.round(input.amount * scale) / scale;
  if (!(amount > 0)) throw new Error("Enter an amount.");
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
  const sourceClassic = programOf(TOKEN);
  const source2022 = programOf(TOKEN_2022);
  const destClassic = destOf(TOKEN);
  const dest2022 = destOf(TOKEN_2022);
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const [, classicOn, t22On, destClassicOn, dest2022On, hash] = await Promise.all([
    ensureFeeSol(owner.toBase58(), { needLamports: 4_000_000, reserveRaw: mint.equals(USDC_MINT) ? Math.round(amount * 1_000_000) : 0 }),
    accountExists(sourceClassic),
    accountExists(source2022),
    accountExists(destClassic),
    accountExists(dest2022),
    blockhash(),
  ]);
  lastBuild = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - started);
  if (!classicOn && !t22On) throw new Error(`This wallet has no ${input.symbol}.`);
  const program = classicOn ? TOKEN : TOKEN_2022;
  const source = classicOn ? sourceClassic : source2022;
  const dest = classicOn ? destClassic : dest2022;
  const destOn = classicOn ? destClassicOn : dest2022On;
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
        { pubkey: dest, isSigner: false, isWritable: true },
        { pubkey: owner, isSigner: true, isWritable: false },
      ],
      data: Buffer.from(u64(raw)),
    }),
  );
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = hash;
  tx.add(...priced(ix));
  const signature = await signAndBroadcast(tx);
  if (!input.quiet) fileFill({ owner: input.owner, symbol: input.symbol, side: "send", usd: amount, mint: input.mint, signature });
  rememberPayee(input.to);
  return { signature };
}

/** SOL from the connected wallet. Phantom signs. Senda does not hold the key. */
export async function paySol(input: { owner: string; to: string; sol: number }): Promise<string> {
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
  });
  rememberPayee(input.to);
  return signature;
}

function ataOf(owner: PublicKey, mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];
}

/** Several USDC payments in one signature. */
export async function payBatch(input: { owner: string; rows: { to: string; usd: number; memo?: string }[] }): Promise<string> {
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
  const info = (await rpc("getAccountInfo", [mint.toBase58(), { encoding: "base64" }])) as { value?: { owner?: string } };
  if (info?.value?.owner !== TOKEN.toBase58()) throw new Error("That token cannot be sent from this desk.");
  const source = ataOf(owner, mint);
  if (!(await accountExists(source))) throw new Error("This wallet does not hold that token.");
  const dest = ataOf(to, mint);
  const raw = BigInt(Math.round(input.ui * 10 ** input.decimals));
  const ix: TransactionInstruction[] = [];
  if (!(await accountExists(dest))) {
    ix.push(
      new TransactionInstruction({
        programId: ATA_PROGRAM,
        keys: [
          { pubkey: owner, isSigner: true, isWritable: true },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: to, isSigner: false, isWritable: false },
          { pubkey: mint, isSigner: false, isWritable: false },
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
      data: Buffer.from(u64(raw)),
    }),
  );
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = await blockhash();
  tx.add(...priced(ix));
  const signature = await signAndBroadcast(tx);
  fileFill({ owner: input.owner, symbol: "SPL", side: "send", usd: input.usd || 0, mint: input.mint, signature });
  rememberPayee(input.to);
  return signature;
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
