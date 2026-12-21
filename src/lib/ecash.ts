import { sha256, sha512 } from "@noble/hashes/sha2.js";

/** Chaum note. The mint signs a hidden serial. The book never stores a wallet. */

export const DENOMS = [1, 5, 10, 25, 100] as const;
export type Denom = (typeof DENOMS)[number];
export const WEEK = 7 * 24 * 60 * 60 * 1000;

export type MintPublic = { n: string; e: string };
export type MintSecret = MintPublic & { d: string };

export type Book = {
  spent: string[];
  issued: Record<string, number>;
  redeemed: Record<string, number>;
};

export function emptyBook(): Book {
  return { spent: [], issued: {}, redeemed: {} };
}

export function epochNow(now = Date.now()): number {
  return Math.floor(now / WEEK);
}

export function assertEpoch(epoch: number, now: number): void {
  if (!Number.isInteger(epoch) || epoch !== epochNow(now)) throw new Error("This note is expired. Nothing was spent.");
}

export function isDenom(n: number): n is Denom {
  return (DENOMS as readonly number[]).includes(n);
}

export function outstanding(book: Book): number {
  return DENOMS.reduce((sum, denom) => {
    const live = (book.issued[String(denom)] || 0) - (book.redeemed[String(denom)] || 0);
    return sum + Math.max(0, live) * denom;
  }, 0);
}

export function assertPrivateBook(book: Book): void {
  const keys = Object.keys(book).sort().join(",");
  if (keys !== "issued,redeemed,spent") throw new Error("The book has a field it must not.");
  const text = JSON.stringify(book);
  if (/wallet|payer|receiver|phantom|address|pubkey|coffer/i.test(text)) throw new Error("The book names a party.");
  if (!Array.isArray(book.spent) || !book.spent.every((row) => /^[0-9a-f]{64}$|^[0-9a-f]{128}$/.test(row))) throw new Error("A spent mark is not a serial hash.");
  for (const side of [book.issued, book.redeemed]) {
    for (const key of Object.keys(side)) if (!isDenom(Number(key))) throw new Error("A count is not a denomination.");
  }
}

export function reserve(book: Book, backingUsd: number, denom: number): Book {
  if (!isDenom(denom)) throw new Error("That denomination is not issued.");
  if (!(backingUsd >= 0)) throw new Error("The pool cannot be read. Nothing was issued.");
  if (outstanding(book) + denom > backingUsd) throw new Error("Unbacked. Nothing was issued.");
  const next: Book = {
    spent: book.spent,
    issued: { ...book.issued, [String(denom)]: (book.issued[String(denom)] || 0) + 1 },
    redeemed: book.redeemed,
  };
  assertPrivateBook(next);
  return next;
}

export function markSpent(book: Book, serialHash: string, denom: number): Book {
  if (!isDenom(denom)) throw new Error("That denomination is not issued.");
  if (!/^[0-9a-f]{64}$|^[0-9a-f]{128}$/.test(serialHash)) throw new Error("A spent mark is not a serial hash.");
  if (book.spent.includes(serialHash)) throw new Error("Already spent. Nothing moved.");
  const issued = book.issued[String(denom)] || 0;
  const redeemed = book.redeemed[String(denom)] || 0;
  if (redeemed + 1 > issued) throw new Error("Forged. Nothing was spent.");
  const next: Book = {
    spent: [...book.spent, serialHash],
    issued: book.issued,
    redeemed: { ...book.redeemed, [String(denom)]: redeemed + 1 },
  };
  assertPrivateBook(next);
  return next;
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

function modInv(a: bigint, m: bigint): bigint {
  let t = 0n;
  let newT = 1n;
  let r = m;
  let newR = ((a % m) + m) % m;
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r > 1n) throw new Error("The blinding factor was not usable.");
  if (t < 0n) t += m;
  return t;
}

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) [x, y] = [y, x % y];
  return x;
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** SHA-512 of the raw serial. This is the mark a new spend writes. */
export function serialMark(serial: Uint8Array): string {
  return hex(sha512(serial));
}

/** SHA-256 of the same bytes. A mark written before the SHA-512 cut still blocks a second spend. */
export function serialMarkLegacy(serial: Uint8Array): string {
  return hex(sha256(serial));
}

export function bytesToBig(bytes: Uint8Array): bigint {
  let n = 0n;
  for (const byte of bytes) n = (n << 8n) + BigInt(byte);
  return n;
}

export function bigToBytes(n: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let x = n;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return out;
}

export function blind(serial: Uint8Array, pub: MintPublic): { blinded: bigint; r: bigint } {
  const n = BigInt(pub.n);
  const e = BigInt(pub.e);
  const message = bytesToBig(serial);
  if (!(message > 0n) || message >= n) throw new Error("That serial cannot be signed.");
  const size = Math.ceil(pub.n.length / 3);
  let r = 0n;
  const buf = new Uint8Array(Math.max(32, size));
  do {
    crypto.getRandomValues(buf);
    r = bytesToBig(buf) % n;
  } while (r <= 1n || gcd(r, n) !== 1n);
  return { blinded: (message * modPow(r, e, n)) % n, r };
}

export function signBlind(blinded: bigint, secret: MintSecret): bigint {
  return modPow(blinded, BigInt(secret.d), BigInt(secret.n));
}

export function unblind(signed: bigint, r: bigint, pub: MintPublic): bigint {
  const n = BigInt(pub.n);
  return (signed * modInv(r, n)) % n;
}

export function verify(serial: Uint8Array, sig: bigint, pub: MintPublic): boolean {
  const n = BigInt(pub.n);
  const message = bytesToBig(serial);
  if (message <= 0n || message >= n || sig <= 0n || sig >= n) return false;
  return modPow(sig, BigInt(pub.e), n) === message;
}

/** The mint's number and the spent mark are not the same view. A match means the blind failed. */
export function cannotLink(blinded: bigint, serial: Uint8Array): boolean {
  if (blinded <= 0n || serial.length !== 32) return false;
  if (bytesToBig(serial) === blinded) return false;
  const mark = serialMark(serial);
  const wide = Math.max(32, Math.ceil(blinded.toString(16).length / 2));
  if (serialMark(bigToBytes(blinded, 32)) === mark) return false;
  if (serialMark(bigToBytes(blinded, wide)) === mark) return false;
  if (serialMarkLegacy(bigToBytes(blinded, 32)) === serialMarkLegacy(serial)) return false;
  return true;
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const byte of bytes) s += String.fromCharCode(byte);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64(text: string): Uint8Array {
  const pad = text.length % 4 === 0 ? "" : "=".repeat(4 - (text.length % 4));
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function packNote(serial: Uint8Array, denom: number, epoch: number, sig: bigint, pub: MintPublic): string {
  const width = Math.ceil(BigInt(pub.n).toString(16).length / 2);
  return `sp1.${denom}.${epoch}.${b64(serial)}.${b64(bigToBytes(sig, width))}`;
}

export function unpackNote(text: string): { serial: Uint8Array; denom: number; epoch: number; sig: bigint } | null {
  const parts = text.trim().split(".");
  if (parts.length !== 5 || parts[0] !== "sp1") return null;
  const denom = Number(parts[1]);
  const epoch = Number(parts[2]);
  if (!isDenom(denom) || !Number.isInteger(epoch)) return null;
  try {
    const serial = fromB64(parts[3]);
    const sig = bytesToBig(fromB64(parts[4]));
    if (serial.length !== 32) return null;
    return { serial, denom, epoch, sig };
  } catch {
    return null;
  }
}

export function splitUsd(usd: number): Denom[] {
  if (!Number.isInteger(usd) || usd < 1) throw new Error("That amount is not a note.");
  const notes: Denom[] = [];
  let left = usd;
  for (const denom of [...DENOMS].reverse()) {
    while (left >= denom) {
      notes.push(denom);
      left -= denom;
    }
  }
  return notes;
}

export function packPurse(notes: string[]): string {
  if (notes.length === 0 || notes.some((note) => !note.startsWith("sp1."))) throw new Error("That is not a purse.");
  return "spurse1~" + notes.join("~");
}

export function unpackPurse(text: string): string[] | null {
  const raw = text.trim();
  if (raw.startsWith("spurse1~")) {
    const pieces = raw.slice("spurse1~".length).split("~");
    if (pieces.length === 0 || pieces.some((piece) => unpackNote(piece) === null)) return null;
    return pieces;
  }
  if (unpackNote(raw)) return [raw];
  return null;
}

export function changeDenoms(have: number, pay: number): Denom[] {
  if (!Number.isInteger(have) || !Number.isInteger(pay) || have < 1 || pay < 1 || pay > have) throw new Error("The note does not cover that.");
  if (pay === have) return [];
  return splitUsd(have - pay);
}

