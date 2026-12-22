/** A message is a Solana transfer plus a sealed memo. Senda does not store the words. */

import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import nacl from "tweetnacl";
import { rpc, signAndBroadcast, phantomProvider, type PhantomProvider } from "@/lib/phantom";

const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const OPEN = "Senda messaging v1";
const PK = "senda.mail.pk.v1";

export type Mail = {
  signature: string;
  from: string;
  to: string;
  text: string;
  at: number | null;
  sealed: boolean;
};

type Note = { signature: string; from: string; to: string; memo: string; at: number | null };

function b64(bytes: Uint8Array): string {
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin);
}

function unb64(value: string): Uint8Array {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function remembered(address: string): Uint8Array | null {
  try {
    const book = JSON.parse(window.localStorage.getItem(PK) || "{}") as Record<string, string>;
    const raw = book[address] ? unb64(book[address]) : null;
    return raw && raw.length === 32 ? raw : null;
  } catch {
    return null;
  }
}

function remember(address: string, key: Uint8Array) {
  try {
    const book = JSON.parse(window.localStorage.getItem(PK) || "{}") as Record<string, string>;
    book[address] = b64(key);
    window.localStorage.setItem(PK, JSON.stringify(book));
  } catch {
    /* private mode */
  }
}

function sealBody(from: string, to: string, text: string): Uint8Array {
  return new TextEncoder().encode(JSON.stringify({ v: 1, from, to, text }));
}

function openBody(raw: string, from: string, to: string): string {
  try {
    const body = JSON.parse(raw) as { v?: number; from?: string; to?: string; text?: string };
    if (body.v !== 1 || body.from !== from || body.to !== to || typeof body.text !== "string") return "";
    return body.text;
  } catch {
    return raw;
  }
}

async function signOpen(): Promise<Uint8Array> {
  const provider = phantomProvider() as (PhantomProvider & { signMessage?: (msg: Uint8Array) => Promise<{ signature: Uint8Array } | Uint8Array> }) | null;
  if (!provider?.signMessage) throw new Error("This wallet cannot sign. Connect Phantom.");
  const signed = await provider.signMessage(new TextEncoder().encode(OPEN));
  return signed instanceof Uint8Array ? signed : signed.signature;
}

/** Same wallet, same words, same key. The signature never goes on the chain. */
export async function messagingKey(): Promise<nacl.BoxKeyPair> {
  const signature = await signOpen();
  if (signature.length < 32) throw new Error("The wallet did not return a signature.");
  const seed = nacl.hash(signature).slice(0, 32);
  return nacl.box.keyPair.fromSecretKey(seed);
}

async function blockhash(): Promise<string> {
  const result = (await rpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } };
  const hash = result?.value?.blockhash;
  if (!hash) throw new Error("The chain did not return a blockhash. Nothing was sent.");
  return hash;
}

function memoIx(owner: PublicKey, text: string): TransactionInstruction {
  return new TransactionInstruction({
    programId: MEMO,
    keys: [{ pubkey: owner, isSigner: true, isWritable: false }],
    data: Buffer.from(new TextEncoder().encode(text)),
  });
}

export async function publishKey(owner: string, publicKey: Uint8Array): Promise<string> {
  const from = new PublicKey(owner);
  const tx = new Transaction();
  tx.feePayer = from;
  tx.recentBlockhash = await blockhash();
  tx.add(memoIx(from, `S1PK:${b64(publicKey)}`));
  const signature = await signAndBroadcast(tx, "message key");
  remember(owner, publicKey);
  return signature;
}

export async function sendMail(input: { owner: string; to: string; text: string; secret: Uint8Array; mine: Uint8Array; theirPublic: Uint8Array }): Promise<string> {
  const text = input.text.trim();
  if (!text) throw new Error("Write a message.");
  if (text.length > 240) throw new Error("240 characters. The sealed memo has to fit in one transaction.");
  let to: PublicKey;
  let from: PublicKey;
  try {
    from = new PublicKey(input.owner);
    to = new PublicKey(input.to.trim());
  } catch {
    throw new Error("That is not a Solana address.");
  }
  if (from.equals(to)) throw new Error("Message someone else.");
  const nonce = nacl.randomBytes(24);
  const boxed = nacl.box(sealBody(from.toBase58(), to.toBase58(), text), nonce, input.theirPublic, input.secret);
  const packed = new Uint8Array(24 + boxed.length);
  packed.set(nonce, 0);
  packed.set(boxed, 24);
  const memo = `S1M:${b64(input.mine)}:${b64(packed)}`;
  if (memo.length > 566) throw new Error("That message does not fit on a memo.");
  const tx = new Transaction();
  tx.feePayer = from;
  tx.recentBlockhash = await blockhash();
  tx.add(SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports: 1 }), memoIx(from, memo));
  return signAndBroadcast(tx, "message");
}

function memoText(ix: { programId?: string; program?: string; parsed?: unknown; data?: string }): string {
  if (typeof ix.parsed === "string") return ix.parsed;
  if (ix.program !== "spl-memo" && ix.programId !== MEMO.toBase58()) return "";
  if (typeof ix.data === "string") {
    try {
      const raw = unb64(ix.data);
      const text = new TextDecoder().decode(raw);
      if (text.startsWith("S1")) return text;
    } catch {
      /* data may be base58, not the memo */
    }
  }
  return "";
}

function instructionsOf(tx: { transaction?: { message?: { instructions?: unknown[] } }; meta?: { innerInstructions?: Array<{ instructions?: unknown[] }> } }): Array<{ programId?: string; program?: string; parsed?: unknown; data?: string }> {
  const outer = tx.transaction?.message?.instructions ?? [];
  const inner = (tx.meta?.innerInstructions ?? []).flatMap((row) => row.instructions ?? []);
  return [...outer, ...inner] as Array<{ programId?: string; program?: string; parsed?: unknown; data?: string }>;
}

async function notesOf(address: string, pages = 1): Promise<Note[]> {
  const notes: Note[] = [];
  let before: string | undefined;
  for (let page = 0; page < pages; page += 1) {
    const cfg: { limit: number; before?: string } = { limit: 25 };
    if (before) cfg.before = before;
    const sigs = (await rpc("getSignaturesForAddress", [address, cfg], true)) as Array<{ signature?: string; blockTime?: number | null; err?: unknown }>;
    const list = Array.isArray(sigs) ? sigs.filter((row) => row.signature && !row.err) : [];
    if (!list.length) break;
    const txs = await Promise.all(
      list.map(async (row) => {
        const tx = (await rpc("getTransaction", [row.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2, commitment: "confirmed" }], true).catch(() => null)) as {
          blockTime?: number | null;
          transaction?: { message?: { instructions?: unknown[] } };
          meta?: { innerInstructions?: Array<{ instructions?: unknown[] }> };
        } | null;
        return { signature: row.signature || "", at: row.blockTime ?? tx?.blockTime ?? null, tx };
      }),
    );
    for (const row of txs) {
      if (!row.tx) continue;
      let memo = "";
      let from = "";
      let to = "";
      for (const ix of instructionsOf(row.tx)) {
        const text = memoText(ix);
        if (text.startsWith("S1")) memo = text;
        const parsed = ix.parsed;
        if (parsed && typeof parsed === "object" && (parsed as { type?: string }).type === "transfer") {
          const info = (parsed as { info?: { source?: string; destination?: string } }).info;
          from = info?.source || from;
          to = info?.destination || to;
        }
      }
      if (!memo) continue;
      if (!from) from = address;
      notes.push({ signature: row.signature, from, to: to || address, memo, at: row.at });
    }
    before = list[list.length - 1]?.signature;
    if (list.length < 25) break;
  }
  return notes;
}

export async function publishedKey(address: string): Promise<Uint8Array | null> {
  const cached = remembered(address);
  if (cached) return cached;
  const notes = await notesOf(address, 2);
  for (const note of notes) {
    if (!note.memo.startsWith("S1PK:")) continue;
    if (note.from && note.from !== address) continue;
    try {
      const raw = unb64(note.memo.slice(5));
      if (raw.length === 32) {
        remember(address, raw);
        return raw;
      }
    } catch {
      /* skip a bad key line */
    }
  }
  return remembered(address);
}

export async function readMail(input: { owner: string; secret: Uint8Array; mine: Uint8Array }): Promise<Mail[]> {
  const notes = await notesOf(input.owner, 1);
  const keys = new Map<string, Uint8Array>();
  const out: Mail[] = [];
  for (const note of notes) {
    if (!note.memo.startsWith("S1M:")) continue;
    const [pub, packed] = note.memo.slice(4).split(":");
    if (!pub || !packed) continue;
    let sender: Uint8Array;
    let body: Uint8Array;
    try {
      sender = unb64(pub);
      body = unb64(packed);
    } catch {
      continue;
    }
    if (sender.length !== 32 || body.length < 25) continue;
    const nonce = body.slice(0, 24);
    const cipher = body.slice(24);
    const from = note.from || input.owner;
    const to = note.to || input.owner;
    const incoming = nacl.box.open(cipher, nonce, sender, input.secret);
    let text = incoming ? openBody(new TextDecoder().decode(incoming), from, to) : "";
    if (!text && nacl.verify(sender, input.mine)) {
      let their = keys.get(to);
      if (!their && to !== input.owner) {
        their = (await publishedKey(to).catch(() => null)) ?? undefined;
        if (their) keys.set(to, their);
      }
      if (their) {
        const opened = nacl.box.open(cipher, nonce, their, input.secret);
        text = opened ? openBody(new TextDecoder().decode(opened), from, to) : "";
      }
    }
    out.push({ signature: note.signature, from, to, text, at: note.at, sealed: !text });
  }
  return out.sort((a, b) => (a.at || 0) - (b.at || 0));
}
