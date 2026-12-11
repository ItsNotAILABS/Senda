/** A bear is a key in the link hash. Handing the link is the payment. The server never sees the key. */

import { Buffer } from "buffer";
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { broadcastSigned, signAndBroadcast } from "@/lib/phantom";
import { bearerLink, makeBearer } from "@/lib/bear-link";
import { planSeries } from "@/lib/series-plan";
import { assertUnlabeled, usdcTransferIx } from "@/lib/bear-plan";
import { spendCap } from "@/lib/spend-cap";
import { ticketOpen, ticketSettle } from "@/lib/ticket-fns";

export type { Bearer as Bear } from "@/lib/bear-link";
export { bearerLink, bearLink, makeBearer, makeBear, readBearer, readBearHash } from "@/lib/bear-link";

const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const SOL_FEE = 8_000_000;

function rpc(method: string, params: unknown[]): Promise<unknown> {
  const urls = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
  return (async () => {
    let last = "RPC failed";
    for (const url of urls) {
      try {
        const r = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        });
        const j = (await r.json()) as { result?: unknown; error?: { message?: string } };
        if (j.error) {
          last = j.error.message || last;
          continue;
        }
        return j.result;
      } catch (e) {
        last = e instanceof Error ? e.message : last;
      }
    }
    throw new Error(last);
  })();
}

function ata(owner: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN.toBuffer(), USDC_MINT.toBuffer()], ATA_PROGRAM)[0];
}

async function blockhash(): Promise<string> {
  const result = (await rpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } };
  const hash = result?.value?.blockhash;
  if (!hash) throw new Error("No blockhash.");
  return hash;
}

async function accountExists(address: PublicKey): Promise<boolean> {
  const result = (await rpc("getAccountInfo", [address.toBase58(), { encoding: "base64" }])) as { value?: unknown };
  return Boolean(result?.value);
}

export async function bearerSol(address: string): Promise<number> {
  const result = (await rpc("getBalance", [address, { commitment: "confirmed" }])) as { value?: number };
  return Number(result?.value || 0) / 1_000_000_000;
}

export async function bearUsdc(address: string): Promise<number> {
  const owner = new PublicKey(address);
  const source = ata(owner);
  if (!(await accountExists(source))) return 0;
  const bal = (await rpc("getTokenAccountBalance", [source.toBase58()])) as { value?: { uiAmount?: number } };
  return Number(bal?.value?.uiAmount || 0);
}

/** USDC in, a little SOL for a later send. No memo. The chain sees an amount, not a reason. */
export async function fundBear(input: { owner: string; bear: string; usd: number }): Promise<string> {
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd > 0)) throw new Error("Enter an amount.");
  const cap = spendCap();
  if (usd > cap) throw new Error(`That is over the spend cap of ${cap}.`);
  let owner: PublicKey;
  let bear: PublicKey;
  try {
    owner = new PublicKey(input.owner);
    bear = new PublicKey(input.bear);
  } catch {
    throw new Error("That is not a Solana address.");
  }
  if (!(await accountExists(ata(owner)))) throw new Error("This wallet has no USDC account.");
  const raw = BigInt(Math.round(usd * 1_000_000));
  const ix: TransactionInstruction[] = [SystemProgram.transfer({ fromPubkey: owner, toPubkey: bear, lamports: SOL_FEE })];
  if (!(await accountExists(ata(bear)))) {
    ix.push(
      new TransactionInstruction({
        programId: ATA_PROGRAM,
        keys: [
          { pubkey: owner, isSigner: true, isWritable: true },
          { pubkey: ata(bear), isSigner: false, isWritable: true },
          { pubkey: bear, isSigner: false, isWritable: false },
          { pubkey: USDC_MINT, isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          { pubkey: TOKEN, isSigner: false, isWritable: false },
        ],
        data: Buffer.alloc(0),
      }),
    );
  }
  ix.push(usdcTransferIx(ata(owner), ata(bear), owner, raw));
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  return signAndBroadcast(tx);
}

async function balanceRaw(source: PublicKey): Promise<bigint> {
  const bal = (await rpc("getTokenAccountBalance", [source.toBase58()])) as { value?: { amount?: string } };
  return BigInt(bal?.value?.amount || "0");
}

function createAtaIx(payer: PublicKey, owner: PublicKey): TransactionInstruction {
  return new TransactionInstruction({
    programId: ATA_PROGRAM,
    keys: [
      { pubkey: payer, isSigner: true, isWritable: true },
      { pubkey: ata(owner), isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: false, isWritable: false },
      { pubkey: USDC_MINT, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN, isSigner: false, isWritable: false },
    ],
    data: Buffer.alloc(0),
  });
}

async function moveBear(input: { secret: Uint8Array; to: PublicKey; raw: bigint; lamports: number }): Promise<string> {
  const bear = Keypair.fromSecretKey(input.secret);
  if (bear.publicKey.equals(input.to)) throw new Error("Send it to a different wallet.");
  const source = ata(bear.publicKey);
  if (!(await accountExists(source))) throw new Error("This bear has no USDC yet.");
  const held = await balanceRaw(source);
  if (input.raw <= 0n || input.raw > held) throw new Error("That is more than this code holds.");
  const ix: TransactionInstruction[] = [];
  if (input.lamports > 0) {
    const sol = (await rpc("getBalance", [bear.publicKey.toBase58(), { commitment: "confirmed" }])) as { value?: number };
    if (Number(sol?.value || 0) < input.lamports + 10_000) throw new Error("This code does not have enough SOL to fund another one.");
    ix.push(SystemProgram.transfer({ fromPubkey: bear.publicKey, toPubkey: input.to, lamports: input.lamports }));
  }
  if (!(await accountExists(ata(input.to)))) ix.push(createAtaIx(bear.publicKey, input.to));
  ix.push(usdcTransferIx(source, ata(input.to), bear.publicKey, input.raw));
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = bear.publicKey;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  tx.sign(bear);
  return broadcastSigned(tx);
}

async function reservedRaw(ticket: string): Promise<{ raw: bigint; receivers: { to: PublicKey; raw: bigint }[] }> {
  const book = await ticketOpen({ data: { ticket } });
  const receivers = book.pays.map((row) => ({ to: new PublicKey(row.receiver), raw: BigInt(row.cents) * 10_000n }));
  return { raw: receivers.reduce((sum, row) => sum + row.raw, 0n), receivers };
}

/** The whole remainder leaves. A recorded ticket payment is paid in the same transaction, and cannot be paid again. */
export async function cashBear(input: { secret: Uint8Array; to: string }): Promise<string> {
  let to: PublicKey;
  try {
    to = new PublicKey(input.to.trim());
  } catch {
    throw new Error("That is not a Solana address.");
  }
  const bear = Keypair.fromSecretKey(input.secret);
  const reserved = await reservedRaw(bear.publicKey.toBase58());
  const source = ata(bear.publicKey);
  if (!(await accountExists(source))) throw new Error("This bear has no USDC yet.");
  const held = await balanceRaw(source);
  if (reserved.raw > held) throw new Error("The ticket book is ahead of the USDC in this code. Nothing was sent.");
  const rest = held - reserved.raw;
  const legs = [...reserved.receivers];
  if (rest > 0n) legs.push({ to, raw: rest });
  if (!legs.length) throw new Error("This ticket is already spent.");
  const ix: TransactionInstruction[] = [];
  for (const leg of legs) {
    if (!(await accountExists(ata(leg.to)))) ix.push(createAtaIx(bear.publicKey, leg.to));
    ix.push(usdcTransferIx(source, ata(leg.to), bear.publicKey, leg.raw));
  }
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = bear.publicKey;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  tx.sign(bear);
  const signature = await broadcastSigned(tx);
  if (reserved.receivers.length) await ticketSettle({ data: { ticket: bear.publicKey.toBase58(), signature } });
  return signature;
}

/** Part of the balance leaves. The rest stays in this code. No memo. */
export async function payBear(input: { secret: Uint8Array; to: string; usd: number }): Promise<string> {
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd >= 0.01)) throw new Error("Pay at least one cent.");
  let to: PublicKey;
  try {
    to = new PublicKey(input.to.trim());
  } catch {
    throw new Error("That is not a Solana address.");
  }
  const bear = Keypair.fromSecretKey(input.secret);
  const source = ata(bear.publicKey);
  if (!(await accountExists(source))) throw new Error("This bear has no USDC yet.");
  const held = await balanceRaw(source);
  const reserved = await reservedRaw(bear.publicKey.toBase58());
  const raw = BigInt(Math.round(usd * 1_000_000));
  if (reserved.raw > held) throw new Error("The ticket book is ahead of the USDC in this code.");
  if (raw > held - reserved.raw) throw new Error("That amount is already spoken for by a ticket payment.");
  if (raw >= held) throw new Error("That is the whole balance. Send it all, or pay less so the rest stays in the code.");
  return moveBear({ secret: input.secret, to, raw, lamports: 0 });
}

/** A new code takes part of this one. The chain sees this address paying that address. It does not see a name. */
export async function splitBear(input: { secret: Uint8Array; usd: number; label?: string }): Promise<{ signature: string; link: string; address: string }> {
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd >= 0.01)) throw new Error("Split at least one cent.");
  const bear = Keypair.fromSecretKey(input.secret);
  const source = ata(bear.publicKey);
  if (!(await accountExists(source))) throw new Error("This bear has no USDC yet.");
  const held = await balanceRaw(source);
  const raw = BigInt(Math.round(usd * 1_000_000));
  if (raw >= held) throw new Error("Leave something in this code. Send it all if you want it empty.");
  const child = makeBearer();
  const signature = await moveBear({ secret: input.secret, to: new PublicKey(child.address), raw, lamports: SOL_FEE });
  return { signature, link: bearerLink(child.secret, input.label || ""), address: child.address };
}

/** One transaction cuts several tickets from one note. The secrets stay in the links. */
export async function splitSeries(input: { secret: Uint8Array; usd: number; count: number; label?: string }): Promise<{ signature: string; tickets: { link: string; address: string }[] }> {
  const usd = Math.round(input.usd * 100) / 100;
  const bear = Keypair.fromSecretKey(input.secret);
  const source = ata(bear.publicKey);
  if (!(await accountExists(source))) throw new Error("This note has no USDC yet.");
  const held = await balanceRaw(source);
  const reserved = await reservedRaw(bear.publicKey.toBase58());
  const free = held > reserved.raw ? held - reserved.raw : 0n;
  const plan = planSeries(Number(free / 10_000n), Math.round(usd * 100), input.count);
  if ("error" in plan) throw new Error(plan.error);
  const sol = (await rpc("getBalance", [bear.publicKey.toBase58(), { commitment: "confirmed" }])) as { value?: number };
  if (Number(sol?.value || 0) < input.count * SOL_FEE + 10_000) throw new Error("This note needs a little SOL for each ticket.");
  const children = Array.from({ length: input.count }, () => makeBearer());
  const each = BigInt(plan.eachCents) * 10_000n;
  const ix: TransactionInstruction[] = [];
  for (const child of children) {
    const to = new PublicKey(child.address);
    ix.push(SystemProgram.transfer({ fromPubkey: bear.publicKey, toPubkey: to, lamports: SOL_FEE }));
    ix.push(createAtaIx(bear.publicKey, to));
    ix.push(usdcTransferIx(source, ata(to), bear.publicKey, each));
  }
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = bear.publicKey;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  tx.sign(bear);
  const signature = await broadcastSigned(tx);
  return {
    signature,
    tickets: children.map((child) => ({ link: bearerLink(child.secret, input.label || ""), address: child.address })),
  };
}

