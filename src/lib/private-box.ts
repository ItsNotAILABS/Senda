/** Passphrase box.
 * v1 is PBKDF2-SHA256 and AES-GCM. v2 is X25519 plus ML-KEM-768.
 * v3 is the send seal: X25519 plus ML-KEM-1024, the strongest set in FIPS 203. SHAKE256 only mixes the two shared secrets. It is not the lock.
 * The passphrase is never stored. Phantom's connect link stays on their X25519 box.
 */

import { x25519 } from "@noble/curves/ed25519";
import { expand, extract } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { shake256 } from "@noble/hashes/sha3.js";
import { ml_kem768, ml_kem1024 } from "@noble/post-quantum/ml-kem.js";

const ITER = 250_000;
const INFO = "Senda-X25519MLKEM768";

export type PrivateBox = {
  v?: 1 | 2 | 3;
  salt: string;
  iv: string;
  box: string;
  eph?: string;
  kem?: string;
};

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function wipe(bytes: Uint8Array) {
  bytes.fill(0);
}

function stretch(ikm: Uint8Array, salt: Uint8Array, info: string, length: number): Uint8Array {
  const prk = extract(sha256, ikm, salt);
  try {
    return expand(sha256, prk, new TextEncoder().encode(info), length);
  } finally {
    wipe(prk);
  }
}

async function rootBits(passphrase: string, salt: Uint8Array): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, 256);
  return new Uint8Array(bits);
}

async function aesKey(raw: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  const copy = new Uint8Array(raw);
  try {
    return await crypto.subtle.importKey("raw", copy, { name: "AES-GCM" }, false, usages);
  } finally {
    wipe(copy);
  }
}

async function passKey(passphrase: string, salt: Uint8Array, usages: KeyUsage[]): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

function mix(version: 2 | 3, kemShare: Uint8Array, xShare: Uint8Array, ephPub: Uint8Array): Uint8Array {
  const joined = new Uint8Array(kemShare.length + xShare.length);
  joined.set(kemShare, 0);
  joined.set(xShare, kemShare.length);
  if (version === 2) {
    const prk = extract(sha256, joined, ephPub);
    try {
      return expand(sha256, prk, new TextEncoder().encode(INFO), 32);
    } finally {
      wipe(joined);
      wipe(prk);
    }
  }
  try {
    return shake256(joined, { dkLen: 32 });
  } finally {
    wipe(joined);
  }
}

function kemOf(version: 2 | 3) {
  return version === 3 ? ml_kem1024 : ml_kem768;
}

function hybridSecret(version: 2 | 3, ikm: Uint8Array, salt: Uint8Array, ephPub: Uint8Array, kemCt: Uint8Array): Uint8Array {
  const xsk = stretch(ikm, salt, "Senda-X25519", 32);
  const kseed = stretch(ikm, salt, version === 3 ? "Senda-ML-KEM-1024" : "Senda-ML-KEM-768", 64);
  const kem = kemOf(version).keygen(kseed);
  const xShare = x25519.getSharedSecret(xsk, ephPub);
  const kemShare = kemOf(version).decapsulate(kemCt, kem.secretKey);
  try {
    return mix(version, kemShare, xShare, ephPub);
  } finally {
    wipe(xsk);
    wipe(kseed);
    wipe(kem.secretKey);
    wipe(xShare);
    wipe(kemShare);
  }
}

export async function sealBytes(plain: Uint8Array, passphrase: string): Promise<PrivateBox> {
  return sealVersion(plain, passphrase, 3);
}

/** A wallet key is wrapped under X25519 and ML-KEM-768. The passphrase is not stored. The Solana key inside does not change. */
export async function sealWalletKey(secret: Uint8Array, passphrase: string): Promise<PrivateBox> {
  return sealVersion(secret, passphrase, 2);
}

/** Open any envelope this desk has ever written, then wrap the same bytes as v2. The address inside does not change. */
export async function migrateEnvelope(row: PrivateBox, passphrase: string): Promise<PrivateBox> {
  const plain = await openBytes(row, passphrase);
  try {
    return await sealVersion(plain, passphrase, 2);
  } finally {
    wipe(plain);
  }
}

async function sealVersion(plain: Uint8Array, passphrase: string, version: 2 | 3): Promise<PrivateBox> {
  if (passphrase.length < 8) throw new Error("Use at least 8 characters. It is not stored.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const ikm = await rootBits(passphrase, salt);
  const xsk = stretch(ikm, salt, "Senda-X25519", 32);
  const kseed = stretch(ikm, salt, version === 3 ? "Senda-ML-KEM-1024" : "Senda-ML-KEM-768", 64);
  const xpk = x25519.getPublicKey(xsk);
  const kem = kemOf(version).keygen(kseed);
  const eph = x25519.utils.randomPrivateKey();
  const ephPub = x25519.getPublicKey(eph);
  const xShare = x25519.getSharedSecret(eph, xpk);
  const enc = kemOf(version).encapsulate(kem.publicKey);
  const raw = mix(version, enc.sharedSecret, xShare, ephPub);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  try {
    const key = await aesKey(raw, ["encrypt"]);
    const boxed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
    return { v: version, salt: b64(salt), eph: b64(ephPub), kem: b64(enc.cipherText), iv: b64(iv), box: b64(boxed) };
  } finally {
    wipe(ikm);
    wipe(xsk);
    wipe(kseed);
    wipe(kem.secretKey);
    wipe(eph);
    wipe(xShare);
    wipe(enc.sharedSecret);
    wipe(raw);
  }
}

export async function openBytes(row: PrivateBox, passphrase: string): Promise<Uint8Array> {
  if (passphrase.length < 8) throw new Error("That passphrase is too short.");
  if ((row.v === 2 || row.v === 3) && row.eph && row.kem) {
    const salt = unb64(row.salt);
    const ikm = await rootBits(passphrase, salt);
    const raw = hybridSecret(row.v === 3 ? 3 : 2, ikm, salt, unb64(row.eph), unb64(row.kem));
    try {
      const key = await aesKey(raw, ["decrypt"]);
      return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(row.iv) }, key, unb64(row.box)));
    } catch {
      throw new Error("That passphrase did not open this.");
    } finally {
      wipe(ikm);
      wipe(raw);
    }
  }
  const key = await passKey(passphrase, unb64(row.salt), ["decrypt"]);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(row.iv) }, key, unb64(row.box)));
  } catch {
    throw new Error("That passphrase did not open this.");
  }
}

export async function sealText(plain: string, passphrase: string): Promise<PrivateBox> {
  return sealBytes(new TextEncoder().encode(plain), passphrase);
}

export async function openText(row: PrivateBox, passphrase: string): Promise<string> {
  const bytes = await openBytes(row, passphrase);
  try {
    return new TextDecoder().decode(bytes);
  } finally {
    wipe(bytes);
  }
}
