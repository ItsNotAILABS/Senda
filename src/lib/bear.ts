/** A bear is a key in the link hash. Handing the link is the payment. The server never sees the key. */

import { Buffer } from "buffer";
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { ACCOUNT_SIZE, createAssociatedTokenAccountIdempotentInstruction, createCloseAccountInstruction, createTransferCheckedInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { broadcastSigned, phantomProvider, rpc, signAndBroadcast } from "@/lib/phantom";
import { bearerLink, makeBearer } from "@/lib/bear-link";
import { planSeries } from "@/lib/series-plan";
import { assertUnlabeled, FEE_OWNER, fundSteps, transferData, usdcTransferIx } from "@/lib/bear-plan";
import { bearSplit } from "@/lib/bear-stack";
import { spendCap } from "@/lib/spend-cap";
import { ticketOpen, ticketSettle } from "@/lib/ticket-fns";

export type { Bearer as Bear } from "@/lib/bear-link";
export { bearerLink, bearLink, makeBearer, makeBear, readBearer, readBearHash } from "@/lib/bear-link";

const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022 = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const SOL_FEE = 8_000_000;

function fitUnits(ix: TransactionInstruction[]): number {
  let units = 3_000;
  for (const row of ix) {
    const id = row.programId.toBase58();
    if (id === SystemProgram.programId.toBase58()) units += 500;
    else if (id === ATA_PROGRAM.toBase58()) units += 40_000;
    else if (id === TOKEN.toBase58() || id === TOKEN_2022.toBase58()) units += 10_000;
    else units += 12_000;
  }
  return Math.min(80_000, Math.max(6_000, units));
}

/** Price is zero. The signature is 5,000 lamports. A 200,000-unit limit is what makes a priority fee large. */
function priceZero(tx: Transaction) {
  if (tx.instructions.some((ix) => ix.programId.equals(ComputeBudgetProgram.programId))) return;
  const units = fitUnits(tx.instructions);
  tx.instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 0 }),
    ...tx.instructions,
  ];
}

async function signStay(tx: Transaction): Promise<string> {
  priceZero(tx);
  const provider = phantomProvider();
  if (provider?.signTransaction) {
    const signed = await provider.signTransaction(tx);
    return broadcastSigned(signed);
  }
  return signAndBroadcast(tx);
}

function readChain(method: string, params: unknown[]): Promise<unknown> {
  return rpc(method, params);
}

function ata(owner: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN.toBuffer(), USDC_MINT.toBuffer()], ATA_PROGRAM)[0];
}

async function blockhash(): Promise<string> {
  const result = (await readChain("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } };
  const hash = result?.value?.blockhash;
  if (!hash) throw new Error("No blockhash.");
  return hash;
}

async function accountExists(address: PublicKey): Promise<boolean> {
  const result = (await readChain("getAccountInfo", [address.toBase58(), { encoding: "base64" }])) as { value?: unknown };
  return Boolean(result?.value);
}

export async function bearerSol(address: string): Promise<number> {
  const result = (await readChain("getBalance", [address, { commitment: "confirmed" }])) as { value?: number };
  return Number(result?.value || 0) / 1_000_000_000;
}

export async function bearUsdc(address: string): Promise<number> {
  const owner = new PublicKey(address);
  const source = ata(owner);
  if (!(await accountExists(source))) return 0;
  const bal = (await readChain("getTokenAccountBalance", [source.toBase58()])) as {
    value?: { uiAmount?: number | null; amount?: string; decimals?: number };
  };
  const ui = bal?.value?.uiAmount;
  if (typeof ui === "number" && Number.isFinite(ui)) return ui;
  const raw = bal?.value?.amount;
  if (raw && /^\d+$/.test(raw)) return Number(raw) / 10 ** (bal?.value?.decimals ?? 6);
  return 0;
}

const KNOWN: Record<string, string> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "USDT",
  So11111111111111111111111111111111111111112: "SOL",
};

export type BearPiece = { mint: string; symbol: string; ui: number; decimals: number; raw: string; program: string; account: string };

export async function bearBag(address: string): Promise<BearPiece[]> {
  const out: BearPiece[] = [];
  for (const program of [TOKEN, TOKEN_2022]) {
    const result = (await readChain("getTokenAccountsByOwner", [address, { programId: program.toBase58() }, { encoding: "jsonParsed" }])) as {
      value?: Array<{ pubkey?: string; account?: { data?: { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmount?: number | null; amount?: string; decimals?: number } } } } } }>;
    } | null;
    if (!result || !Array.isArray(result.value)) throw new Error("The chain did not return this code. It was not read as empty.");
    for (const row of result.value) {
      const info = row.account?.data?.parsed?.info;
      const mint = info?.mint || "";
      const amount = info?.tokenAmount;
      const raw = amount?.amount || "0";
      if (!mint || raw === "0") continue;
      const account = row.pubkey || getAssociatedTokenAddressSync(new PublicKey(mint), new PublicKey(address), false, program).toBase58();
      const decimals = amount?.decimals ?? 0;
      const ui = typeof amount?.uiAmount === "number" ? amount.uiAmount : Number(raw) / 10 ** decimals;
      out.push({ mint, symbol: KNOWN[mint] || `${mint.slice(0, 4)}…${mint.slice(-4)}`, ui, decimals, raw, program: program.toBase58(), account });
    }
  }
  return out.sort((a, b) => Number(b.symbol === "USDC") - Number(a.symbol === "USDC"));
}

async function rentFor(bytes: number): Promise<number> {
  const n = (await readChain("getMinimumBalanceForRentExemption", [bytes])) as number;
  const rent = Number(n || 0);
  return rent > 0 ? rent : bytes === 0 ? 329_600 : bytes <= ACCOUNT_SIZE ? 754_475 : 798_250;
}

/** Same cut as py/senda_cover. 0.0016 SOL at today's rent. Higher if the floor rises. */
export function coverLamports(tokenRent: number, systemRent: number, fee = 10_000, tokens = 1): number {
  const n = Math.max(1, tokens);
  const floor = n * tokenRent + systemRent + fee;
  return Math.max(1_600_000, floor);
}

/** SOL to put in a new code so the claim cannot come up short. */
export async function coverForNewCode(): Promise<{ lamports: number; sol: number }> {
  const token = Math.max(await rentFor(ACCOUNT_SIZE), await rentFor(182));
  const system = await rentFor(0);
  let lamports = coverLamports(token, system, 10_000, 1);
  try {
    const { coverQuote } = await import("@/lib/cover-fns");
    const quoted = await coverQuote({ data: { tokenRent: token, systemRent: system, fee: 10_000, tokens: 1 } });
    if (quoted.lamports > lamports) lamports = quoted.lamports;
  } catch {
    /* the phone still uses the same cut */
  }
  return { lamports, sol: lamports / 1_000_000_000 };
}

export async function claimCover(code: string): Promise<{ ok: boolean; sol: number; need: number; line: string }> {
  const [bag, sol] = await Promise.all([
    bearBag(code),
    readChain("getBalance", [code, { commitment: "confirmed" }]) as Promise<{ value?: number }>,
  ]);
  const held = Number(sol?.value || 0);
  const rent = Math.max(await rentFor(ACCOUNT_SIZE), await rentFor(182));
  const floor = await rentFor(0);
  const need = bag.length * rent + floor + 10_000;
  const solUi = held / 1_000_000_000;
  if (!bag.length) {
    const emptyFloor = await rentFor(0);
    const emptyFee = 5_000;
    if (held > emptyFloor + emptyFee) {
      return { ok: true, sol: solUi, need: (emptyFloor + emptyFee) / 1_000_000_000, line: "This code holds SOL. The claim sends that SOL. The rent floor stays on the code." };
    }
    return { ok: false, sol: solUi, need: 0, line: "This code is empty. Nothing will move." };
  }
  if (held < need) return { ok: false, sol: solUi, need: need / 1_000_000_000, line: `Short ${((need - held) / 1_000_000_000).toFixed(4)} SOL of the rent floor. Nothing will move. Your wallet is not charged.` };
  return { ok: true, sol: solUi, need: need / 1_000_000_000, line: `Rent floor is ${(rent / 1_000_000_000).toFixed(6)} SOL for the token account and ${(floor / 1_000_000_000).toFixed(6)} SOL for the code. Closing the empty account returns that rent to this wallet.` };
}

function ataFor(owner: PublicKey, mint: PublicKey, program: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), program.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0];
}

export async function depositBear(input: { owner: string; bear: string; mint: string; symbol: string; amount: number; decimals: number }): Promise<string> {
  if (!(input.amount > 0)) throw new Error("Enter an amount.");
  if (input.mint === USDC_MINT.toBase58()) return fundBear({ owner: input.owner, bear: input.bear, usd: input.amount });
  const { addressRisk } = await import("@/lib/address-risk");
  const risk = addressRisk(input.bear);
  if (risk.stop) throw new Error(risk.line);
  let owner: PublicKey;
  let bear: PublicKey;
  let mint: PublicKey;
  try {
    owner = new PublicKey(input.owner);
    bear = new PublicKey(input.bear);
    mint = new PublicKey(input.mint);
  } catch {
    throw new Error("That is not a Solana address.");
  }
  const sourceClassic = ataFor(owner, mint, TOKEN);
  const source2022 = ataFor(owner, mint, TOKEN_2022);
  const classicOn = await accountExists(sourceClassic);
  const newerOn = await accountExists(source2022);
  if (!classicOn && !newerOn) throw new Error(`This wallet has no ${input.symbol}.`);
  const program = classicOn ? TOKEN : TOKEN_2022;
  const source = classicOn ? sourceClassic : source2022;
  const dest = ataFor(bear, mint, program);
  const raw = BigInt(Math.round(input.amount * 10 ** input.decimals));
  if (raw <= 0n) throw new Error("Enter an amount.");
  const split = await bearSplit({ data: { raw: Number(raw) } });
  const cut = { ticket: BigInt(split.ticket), fee: BigInt(split.fee) };
  const house = new PublicKey(FEE_OWNER);
  const feeDest = ataFor(house, mint, program);
  const destLive = await accountExists(dest);
  const feeLive = cut.fee > 0n ? await accountExists(feeDest) : true;
  const steps = fundSteps(destLive, cut.fee, feeLive);
  const need = (await coverForNewCode()).lamports;
  const have = Number(((await readChain("getBalance", [bear.toBase58(), { commitment: "confirmed" }])) as { value?: number }).value || 0);
  const top = Math.max(0, need - have);
  const sender = Number(((await readChain("getBalance", [owner.toBase58(), { commitment: "confirmed" }])) as { value?: number }).value || 0);
  if (sender < top + 15_000) {
    throw new Error(`The ${input.amount} ${input.symbol} goes in whole. This wallet needs ${(need / 1_000_000_000).toFixed(4)} SOL beside it so they can take the code out. That SOL is not taken from the ${input.symbol}.`);
  }
  const ix: TransactionInstruction[] = [];
  if (top > 0) ix.push(SystemProgram.transfer({ fromPubkey: owner, toPubkey: bear, lamports: top }));
  for (const step of steps) {
    if (step === "create-dest") ix.push(createAssociatedTokenAccountIdempotentInstruction(owner, dest, bear, mint, program));
    else if (step === "create-fee") ix.push(createAssociatedTokenAccountIdempotentInstruction(owner, feeDest, house, mint, program));
    else if (step === "transfer-ticket") {
      ix.push(new TransactionInstruction({
        programId: program,
        keys: [
          { pubkey: source, isSigner: false, isWritable: true },
          { pubkey: dest, isSigner: false, isWritable: true },
          { pubkey: owner, isSigner: true, isWritable: false },
        ],
        data: transferData(cut.ticket),
      }));
    } else if (step === "transfer-fee") {
      ix.push(new TransactionInstruction({
        programId: program,
        keys: [
          { pubkey: source, isSigner: false, isWritable: true },
          { pubkey: feeDest, isSigner: false, isWritable: true },
          { pubkey: owner, isSigner: true, isWritable: false },
        ],
        data: transferData(cut.fee),
      }));
    }
  }
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  return signStay(tx);
}

export async function releaseBear(input: { secret: Uint8Array; to: string; allowWallet?: boolean }): Promise<string> {
  const where = input.to.trim();
  if (!where) throw new Error("Enter an address.");
  let to: PublicKey;
  try {
    to = new PublicKey(where);
  } catch {
    throw new Error("That is not a Solana address.");
  }
  const bear = Keypair.fromSecretKey(input.secret);
  if (bear.publicKey.equals(to)) throw new Error("Send it to a different wallet.");
  const bag = await bearBag(bear.publicKey.toBase58());
  const ix: TransactionInstruction[] = [];
  if (!bag.length) {
    const sol = (await readChain("getBalance", [bear.publicKey.toBase58(), { commitment: "confirmed" }])) as { value?: number };
    const held = Number(sol?.value || 0);
    const floor = await rentFor(0);
    const fee = 5_000;
    if (held <= floor + fee) throw new Error("This code is empty. Nothing moved.");
    const leftover = held - floor - fee;
    const destLive = await accountExists(to);
    if (!destLive && leftover < floor) throw new Error("That address is new and this SOL does not cover its rent. Nothing moved.");
    ix.push(SystemProgram.transfer({ fromPubkey: bear.publicKey, toPubkey: to, lamports: leftover }));
  } else {
  let opened = 0;
  for (const piece of bag) {
    const mint = new PublicKey(piece.mint);
    const program = new PublicKey(piece.program || TOKEN.toBase58());
    const source = new PublicKey(piece.account);
    const dest = getAssociatedTokenAddressSync(mint, to, false, program);
    if (!(await accountExists(dest))) opened += 1;
    ix.push(createAssociatedTokenAccountIdempotentInstruction(bear.publicKey, dest, to, mint, program));
    ix.push(createTransferCheckedInstruction(source, mint, dest, bear.publicKey, BigInt(piece.raw), piece.decimals, [], program));
    ix.push(createCloseAccountInstruction(source, to, bear.publicKey, [], program));
  }
  const sol = (await readChain("getBalance", [bear.publicKey.toBase58(), { commitment: "confirmed" }])) as { value?: number };
  const held = Number(sol?.value || 0);
  const rent = opened * (await rentFor(ACCOUNT_SIZE));
  const floor = await rentFor(0);
  const fee = 5_000;
  if (held < rent + floor + fee) throw new Error("This code does not hold enough SOL to open the account and stay open. Nothing moved. Your wallet was not charged.");
  const leftover = held - rent - floor - fee;
  const destLive = await accountExists(to);
  if (leftover > 0 && (destLive || leftover >= floor)) {
    ix.push(SystemProgram.transfer({ fromPubkey: bear.publicKey, toPubkey: to, lamports: leftover }));
  }
  }
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = bear.publicKey;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  priceZero(tx);
  tx.sign(bear);
  try {
    return await broadcastSigned(tx);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "The chain rejected this before it was sent.";
    if (/insufficient funds for rent|not rent exempt/i.test(msg)) throw new Error("This code does not hold enough SOL to open the account and stay open. Nothing moved. Your wallet was not charged.");
    throw new Error(msg.slice(0, 240));
  }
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
  const need = (await coverForNewCode()).lamports;
  const have = Number(((await readChain("getBalance", [bear.toBase58(), { commitment: "confirmed" }])) as { value?: number }).value || 0);
  const top = Math.max(0, need - have);
  const sender = Number(((await readChain("getBalance", [owner.toBase58(), { commitment: "confirmed" }])) as { value?: number }).value || 0);
  if (sender < top + 15_000) {
    throw new Error(`The ${usd} USDC goes in whole. This wallet needs ${(need / 1_000_000_000).toFixed(4)} SOL beside it so they can take the code out. That SOL is not taken from the USDC.`);
  }
  const raw = BigInt(Math.round(usd * 1_000_000));
  const split = await bearSplit({ data: { raw: Number(raw) } });
  const cut = { ticket: BigInt(split.ticket), fee: BigInt(split.fee) };
  const house = new PublicKey(FEE_OWNER);
  const feeDest = ata(house);
  const destLive = await accountExists(ata(bear));
  const feeLive = cut.fee > 0n ? await accountExists(feeDest) : true;
  const steps = fundSteps(destLive, cut.fee, feeLive);
  const ix: TransactionInstruction[] = [];
  if (top > 0) ix.push(SystemProgram.transfer({ fromPubkey: owner, toPubkey: bear, lamports: top }));
  for (const step of steps) {
    if (step === "create-dest") ix.push(createAssociatedTokenAccountIdempotentInstruction(owner, ata(bear), bear, USDC_MINT, TOKEN));
    else if (step === "create-fee") ix.push(createAssociatedTokenAccountIdempotentInstruction(owner, feeDest, house, USDC_MINT, TOKEN));
    else if (step === "transfer-ticket") ix.push(usdcTransferIx(ata(owner), ata(bear), owner, cut.ticket));
    else if (step === "transfer-fee") ix.push(usdcTransferIx(ata(owner), feeDest, owner, cut.fee));
  }
  assertUnlabeled(ix);
  const tx = new Transaction();
  tx.feePayer = owner;
  tx.recentBlockhash = await blockhash();
  tx.add(...ix);
  return signStay(tx);
}

async function balanceRaw(source: PublicKey): Promise<bigint> {
  const bal = (await readChain("getTokenAccountBalance", [source.toBase58()])) as { value?: { amount?: string } };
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
    const sol = (await readChain("getBalance", [bear.publicKey.toBase58(), { commitment: "confirmed" }])) as { value?: number };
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
  priceZero(tx);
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
    to = new PublicKey(input.to.replace(/\s+/g, ""));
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
  priceZero(tx);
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
    to = new PublicKey(input.to.replace(/\s+/g, ""));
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
  const sol = (await readChain("getBalance", [bear.publicKey.toBase58(), { commitment: "confirmed" }])) as { value?: number };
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
  priceZero(tx);
  tx.sign(bear);
  const signature = await broadcastSigned(tx);
  return {
    signature,
    tickets: children.map((child) => ({ link: bearerLink(child.secret, input.label || ""), address: child.address })),
  };
}

