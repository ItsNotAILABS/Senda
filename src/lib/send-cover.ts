import { createServerFn } from "@tanstack/react-start";
import { Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { z } from "zod";
import { priorityIx, slotHash } from "@/lib/slot";
import { isUsdcMintAccount, noteSkippedFee, sendCut, usdcFeeAccount } from "@/lib/desk-fee";
import { readHost, writeHost } from "@/lib/host-dir";

const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA_PROGRAM = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const SYSTEM = new PublicKey("11111111111111111111111111111111");
const USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const DAY_LAMPORTS = 80_000_000;
const COVER_EMPTY = "Send cover is empty. The USDC was not sent.";

function ata(owner: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN.toBuffer(), USDC.toBuffer()], ATA_PROGRAM)[0];
}

function u64(amount: bigint): Uint8Array {
  const d = new Uint8Array(9);
  d[0] = 3;
  new DataView(d.buffer).setBigUint64(1, amount, true);
  return d;
}

async function rpc(method: string, params: unknown[]): Promise<unknown> {
  const urls = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
  let last = "RPC failed";
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(12000),
      });
      const body = (await res.json()) as { result?: unknown; error?: { message?: string } };
      if (body.error) {
        last = body.error.message || last;
        continue;
      }
      return body.result;
    } catch (error) {
      last = error instanceof Error ? error.message : last;
    }
  }
  throw new Error(last);
}

async function sponsor(): Promise<Keypair> {
  let saved: string | null = null;
  try {
    saved = await readHost("send-cover-key.json");
  } catch {
    throw new Error(COVER_EMPTY);
  }
  if (saved) {
    try {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved) as number[]));
    } catch {
      /* unreadable key, write a new one */
    }
  }
  const made = Keypair.generate();
  try {
    await writeHost("send-cover-key.json", JSON.stringify(Array.from(made.secretKey)));
  } catch {
    throw new Error(COVER_EMPTY);
  }
  return made;
}

async function room(address: string, need: number): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  let row = { day, lamports: 0 };
  let saved: string | null = null;
  try {
    saved = await readHost("send-cover-ledger.json");
  } catch {
    throw new Error(COVER_EMPTY);
  }
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as { day?: string; lamports?: number };
      if (parsed.day === day) row = { day, lamports: Number(parsed.lamports) || 0 };
    } catch {
      /* a new day starts at zero */
    }
  }
  if (row.lamports + need > DAY_LAMPORTS) {
    throw new Error("Send cover is used up for today. The USDC was not sent.");
  }
  const bal = (await rpc("getBalance", [address])) as { value?: number };
  if ((bal?.value ?? 0) < need) {
    throw new Error(`Send cover is empty. ${address} needs a little SOL. The USDC was not sent.`);
  }
  try {
    await writeHost("send-cover-ledger.json", JSON.stringify({ day, lamports: row.lamports + need }));
  } catch {
    throw new Error(COVER_EMPTY);
  }
}

/** The cover pays the network fee and opens a new USDC account. The sender still signs the USDC. */
export const coverUsdc = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      owner: z.string().min(32).max(48),
      to: z.string().min(32).max(48),
      usd: z.number(),
      memo: z.string().max(80).optional(),
      deskFee: z.boolean().optional(),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const usd = Math.round(data.usd * 100) / 100;
    if (!(usd > 0) || usd > 5000) throw new Error("That amount is not covered.");
    let owner: PublicKey;
    let to: PublicKey;
    try {
      owner = new PublicKey(data.owner);
      to = new PublicKey(data.to.trim());
    } catch {
      throw new Error("That is not a Solana address.");
    }
    if (owner.equals(to)) throw new Error("Pay someone else.");
    const payer = await sponsor();
    const source = ata(owner);
    const sourceInfo = (await rpc("getAccountInfo", [source.toBase58(), { encoding: "base64" }])) as { value?: unknown };
    if (!sourceInfo?.value) throw new Error("This wallet has no USDC account.");
    const dest = ata(to);
    const destInfo = (await rpc("getAccountInfo", [dest.toBase58(), { encoding: "base64" }])) as { value?: unknown };
    const open = !destInfo?.value;
    const need = open ? 2_500_000 : 20_000;
    await room(payer.publicKey.toBase58(), need);
    const raw = BigInt(Math.round(usd * 1_000_000));
    const reference = Keypair.generate().publicKey;
    const ix: TransactionInstruction[] = [];
    if (open) {
      ix.push(
        new TransactionInstruction({
          programId: ATA_PROGRAM,
          keys: [
            { pubkey: payer.publicKey, isSigner: true, isWritable: true },
            { pubkey: dest, isSigner: false, isWritable: true },
            { pubkey: to, isSigner: false, isWritable: false },
            { pubkey: USDC, isSigner: false, isWritable: false },
            { pubkey: SYSTEM, isSigner: false, isWritable: false },
            { pubkey: TOKEN, isSigner: false, isWritable: false },
          ],
          data: Buffer.from([1]),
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
    const memo = `${data.memo || `Senda USDC ${usd}`} ref=${reference.toBase58()}`.slice(0, 200);
    ix.push(
      new TransactionInstruction({
        programId: MEMO,
        keys: [{ pubkey: owner, isSigner: true, isWritable: false }],
        data: Buffer.from(new TextEncoder().encode(memo)),
      }),
    );
    let feeUsd = 0;
    const cut = sendCut(usd);
    if (cut.usd > 0 && data.deskFee === false) noteSkippedFee("the send asked to skip the USDC fee");
    if (cut.usd > 0 && data.deskFee !== false) {
      const acct = usdcFeeAccount();
      try {
        const feeDest = new PublicKey(acct);
        const feeInfo = (await rpc("getAccountInfo", [feeDest.toBase58(), { encoding: "base64" }])) as {
          value?: { owner?: string; data?: [string, string] } | null;
        };
        const row = feeInfo?.value;
        const data64 = row?.data?.[0] || "";
        if (!feeDest.equals(dest) && row && isUsdcMintAccount(row.owner || "", data64)) {
          feeUsd = cut.usd;
          ix.push(
            new TransactionInstruction({
              programId: TOKEN,
              keys: [
                { pubkey: source, isSigner: false, isWritable: true },
                { pubkey: feeDest, isSigner: false, isWritable: true },
                { pubkey: owner, isSigner: true, isWritable: false },
              ],
              data: Buffer.from(u64(BigInt(Math.round(feeUsd * 1_000_000)))),
            }),
          );
        } else {
          noteSkippedFee(row ? "the fee address is not a USDC token account, so the send went without it" : "the fee USDC account is not open, so the send went without it");
        }
      } catch (error) {
        noteSkippedFee(error instanceof Error ? error.message : "the fee account could not be read");
      }
    }
    const slot = await slotHash(rpc);
    const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: slot.hash });
    tx.add(priorityIx(slot.microLamports), ...ix);
    tx.partialSign(payer);
    const rawTx = tx.serialize({ requireAllSignatures: false, verifySignatures: false });
    return {
      tx: Buffer.from(rawTx).toString("base64"),
      reference: reference.toBase58(),
      feeUsd,
      cover: payer.publicKey.toBase58(),
    };
  });
