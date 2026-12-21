import { sha256 } from "@noble/hashes/sha2.js";
import nacl from "tweetnacl";

/** Sendapay slip. 162 bytes. Little-endian amounts. The issuer signs the first 98. */

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const SLIP_CAP_SEC = 90 * 24 * 60 * 60;

export type OpenSlip = {
  version: number;
  kind: number;
  mint: string;
  amount: bigint;
  claim: Uint8Array;
  issuer: string;
  issued: number;
  exp: number;
  hash: string;
};

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  const raw = typeof btoa === "function" ? btoa(s) : Buffer.from(bytes).toString("base64");
  return raw.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromB64url(text: string): Uint8Array {
  const pad = text.replaceAll("-", "+").replaceAll("_", "/");
  const raw = typeof atob === "function" ? atob(pad) : Buffer.from(pad, "base64").toString("binary");
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function b58(bytes: Uint8Array): string {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = 0n;
  for (const b of bytes) n = (n << 8n) + BigInt(b);
  let s = "";
  while (n > 0n) {
    s = alphabet[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    s = `1${s}`;
  }
  return s || "1";
}

export function claimHash(claim: Uint8Array): string {
  return [...sha256(claim)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildUnsigned(input: { mint: Uint8Array; amount: bigint; claim: Uint8Array; issuer: Uint8Array; issued: number; exp: number }): Uint8Array {
  if (input.mint.length !== 32 || input.claim.length !== 16 || input.issuer.length !== 32) throw new Error("The slip fields are the wrong size.");
  if (input.amount <= 0n || input.amount > 0xff_ffff_ffff_ffffn) throw new Error("The amount is not a whole number of base units.");
  if (!(input.exp > input.issued)) throw new Error("A slip needs an expiry.");
  if (input.exp - input.issued > SLIP_CAP_SEC) throw new Error("A slip lasts 90 days at most.");
  const out = new Uint8Array(98);
  out[0] = 1;
  out[1] = 1;
  out.set(input.mint, 2);
  const view = new DataView(out.buffer);
  view.setBigUint64(34, input.amount, true);
  out.set(input.claim, 42);
  out.set(input.issuer, 58);
  view.setUint32(90, input.issued, true);
  view.setUint32(94, input.exp, true);
  return out;
}

export function sealSlip(unsigned: Uint8Array, signature: Uint8Array): Uint8Array {
  if (unsigned.length !== 98 || signature.length !== 64) throw new Error("A slip is 98 bytes plus a 64-byte signature.");
  const out = new Uint8Array(162);
  out.set(unsigned, 0);
  out.set(signature, 98);
  return out;
}

export function slipText(bytes: Uint8Array): string {
  if (bytes.length !== 162) throw new Error("A slip is 162 bytes.");
  return b64url(bytes);
}

export function readSlip(text: string): OpenSlip {
  const bytes = fromB64url(text.trim());
  if (bytes.length !== 162) throw new Error("That is not a 162-byte slip.");
  if (bytes[0] !== 1 || bytes[1] !== 1) throw new Error("This desk does not know that slip.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const amount = view.getBigUint64(34, true);
  const issued = view.getUint32(90, true);
  const exp = view.getUint32(94, true);
  const mint = bytes.slice(2, 34);
  const claim = bytes.slice(42, 58);
  const issuer = bytes.slice(58, 90);
  const signature = bytes.slice(98);
  if (!nacl.sign.detached.verify(bytes.slice(0, 98), signature, issuer)) throw new Error("The issuer signature does not match. Nothing was paid.");
  return { version: 1, kind: 1, mint: b58(mint), amount, claim, issuer: b58(issuer), issued, exp, hash: claimHash(claim) };
}
