/** Falcon-512 recovery key for one address. The secret is sealed in this browser.
 * Solana does not verify this signature. The test cluster does. Mainnet does not.
 */

import { falcon512 } from "@noble/post-quantum/falcon.js";
import { openBytes, sealBytes, type PrivateBox } from "@/lib/private-box";

const KEY = "senda.native.falcon.v1";

export type FalconRecord = {
  address: string;
  publicKey: string;
  sealed: PrivateBox;
};

function read(): FalconRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY) || "[]") as FalconRecord[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function falconFor(address: string): FalconRecord | null {
  return read().find((row) => row.address === address) ?? null;
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(value: string): Uint8Array {
  const raw = atob(value);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** Makes the key, checks one signature, seals the secret. The secret is not returned. */
export async function makeFalcon(address: string, passphrase: string): Promise<FalconRecord> {
  if (address.length < 32) throw new Error("The recovery key needs the hold address.");
  const keys = falcon512.keygen();
  const msg = new TextEncoder().encode(`senda-hold:${address}`);
  try {
    const sig = falcon512.sign(msg, keys.secretKey);
    if (!falcon512.verify(sig, msg, keys.publicKey)) throw new Error("The Falcon signature did not check. Nothing was stored.");
    const sealed = await sealBytes(keys.secretKey, passphrase);
    const row: FalconRecord = { address, publicKey: b64(keys.publicKey), sealed };
    const next = read().filter((item) => item.address !== address);
    next.unshift(row);
    window.localStorage.setItem(KEY, JSON.stringify(next.slice(0, 8)));
    return row;
  } finally {
    keys.secretKey.fill(0);
  }
}

/** Opens the sealed secret only to check the same signature, then wipes it. */
export async function checkFalcon(address: string, passphrase: string): Promise<boolean> {
  const row = falconFor(address);
  if (!row) throw new Error("This address has no Falcon key on this device.");
  const secret = await openBytes(row.sealed, passphrase);
  try {
    const msg = new TextEncoder().encode(`senda-hold:${address}`);
    const sig = falcon512.sign(msg, secret);
    return falcon512.verify(sig, msg, unb64(row.publicKey));
  } finally {
    secret.fill(0);
  }
}
