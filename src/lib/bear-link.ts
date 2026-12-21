import { Keypair } from "@solana/web3.js";

export type Bearer = { secret: Uint8Array; address: string; label: string };
export type Carrier = "qr" | "link" | "token";

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function cleanLabel(label: string): string {
  return label.replace(/[~#&\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

export function makeBearer(): Bearer {
  const kp = Keypair.generate();
  return { secret: kp.secretKey, address: kp.publicKey.toBase58(), label: "" };
}

export function bearerToken(secret: Uint8Array, label = ""): string {
  if (secret.length !== 64) throw new Error("That is not a SENDAPrivate bearer.");
  const note = cleanLabel(label);
  const key = b64url(secret);
  return note ? `${key}~${encodeURIComponent(note)}` : key;
}

/** A path, not a hash. A hash is dropped when another phone opens the installed app. */
export function bearerLink(secret: Uint8Array, label = ""): string {
  return `/c/${bearerToken(secret, label)}`;
}

export function readBearer(hash: string): Bearer | null {
  const raw = hash.replace(/^#/, "").trim();
  if (!raw || raw.includes("&") || raw.toLowerCase().includes("memo")) return null;
  if (raw.startsWith("tn.") || raw.startsWith("tk.") || raw.startsWith("vl1.") || raw.startsWith("vt1.") || raw.startsWith("w1.") || raw.startsWith("p1.") || raw.startsWith("r1.")) return null;
  const cut = raw.indexOf("~");
  const key = cut === -1 ? raw : raw.slice(0, cut);
  const note = cut === -1 ? "" : cleanLabel(decodeURIComponent(raw.slice(cut + 1)));
  try {
    const secret = fromB64url(key);
    if (secret.length !== 64) return null;
    return { secret, address: Keypair.fromSecretKey(secret).publicKey.toBase58(), label: note };
  } catch {
    return null;
  }
}

/** A full link, a hash, or the token by itself. The key never needs a server. */
export function openBearer(text: string): Bearer | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const path = trimmed.match(/\/c\/([^?\s#]+)/);
  if (path) return readBearer(`#${decodeURIComponent(path[1])}`);
  const hashAt = trimmed.indexOf("#");
  if (hashAt >= 0) return readBearer(trimmed.slice(hashAt));
  if (trimmed.startsWith("/private")) return readBearer(trimmed.slice("/private".length));
  return readBearer(`#${trimmed}`);
}

/** Two pieces. Neither share is a key. Both together are the bearer. Lose one and this app cannot open it. */
export function twinShares(secret: Uint8Array): { note: string; card: string } {
  if (secret.length !== 64) throw new Error("That is not a SENDAPrivate bearer.");
  const note = crypto.getRandomValues(new Uint8Array(64));
  const card = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) card[i] = secret[i] ^ note[i];
  return { note: `tn.${b64url(note)}`, card: `tk.${b64url(card)}` };
}

export function joinTwin(note: string, card: string): Bearer | null {
  const parts = [note.trim(), card.trim()];
  const notePart = parts.find((part) => part.startsWith("tn."));
  const cardPart = parts.find((part) => part.startsWith("tk."));
  if (!notePart || !cardPart) return null;
  try {
    const a = fromB64url(notePart.slice(3));
    const b = fromB64url(cardPart.slice(3));
    if (a.length !== 64 || b.length !== 64) return null;
    const secret = new Uint8Array(64);
    for (let i = 0; i < 64; i += 1) secret[i] = a[i] ^ b[i];
    return { secret, address: Keypair.fromSecretKey(secret).publicKey.toBase58(), label: "" };
  } catch {
    return null;
  }
}

export const makeBear = makeBearer;
export function bearLink(secret: Uint8Array): string {
  return bearerLink(secret);
}
export function readBearHash(hash: string): Bearer | null {
  return readBearer(hash);
}
