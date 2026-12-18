/** A vault inside Vault. Ciphertext only, sealed with the v3 box (X25519 + ML-KEM-1024). The passphrase is not stored. These keys do not sign a trade. */

import { secp256k1 } from "@noble/curves/secp256k1";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { openText, sealText, type PrivateBox } from "@/lib/private-box";

const STORE = "senda.portal.vault.v1";
const MAX_INNER = 12;

export type PortalKind = "note" | "solana" | "evm";

export type PortalVault = {
  id: string;
  name: string;
  kind: PortalKind;
  address: string;
  preview: string;
};

export type PortalView = {
  solana: string;
  evm: string;
  vaults: PortalVault[];
};

type RawVault = { id: string; name: string; kind: PortalKind; secret: string };
type Raw = { v: 1; solana: string; evm: string; vaults: RawVault[] };

export type PortalSession = {
  view: () => PortalView;
  reveal: (id: string) => string;
  addVault: (input: { name: string; kind: PortalKind; note?: string }) => Promise<PortalView>;
  lock: () => void;
};

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(value: string): Uint8Array {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function wipe(bytes: Uint8Array) {
  bytes.fill(0);
}

function hex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** EIP-55 address from a 32-byte secp256k1 secret. */
export function evmAddress(secret: Uint8Array): string {
  const pub = secp256k1.getPublicKey(secret, false);
  const hash = keccak_256(pub.subarray(1));
  const body = hex(hash.subarray(12));
  const mixed = keccak_256(new TextEncoder().encode(body));
  let out = "0x";
  for (let i = 0; i < 40; i += 1) {
    const byte = mixed[i >> 1] ?? 0;
    const nibble = (i & 1) === 0 ? byte >> 4 : byte & 0x0f;
    const ch = body[i] ?? "0";
    out += nibble >= 8 ? ch.toUpperCase() : ch;
  }
  return out;
}

function freshEvm(): Uint8Array {
  for (let i = 0; i < 8; i += 1) {
    const secret = secp256k1.utils.randomSecretKey();
    try {
      evmAddress(secret);
      return secret;
    } catch {
      wipe(secret);
    }
  }
  throw new Error("Could not draw an EVM key.");
}

function secret58(secretB64: string): string {
  const bytes = unb64(secretB64);
  try {
    return bs58.encode(bytes);
  } finally {
    wipe(bytes);
  }
}

function solanaAddress(secretB64: string): string {
  const bytes = unb64(secretB64);
  try {
    return Keypair.fromSecretKey(bytes).publicKey.toBase58();
  } finally {
    wipe(bytes);
  }
}

function evmFromStored(secretHex: string): string {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) bytes[i] = Number.parseInt(secretHex.slice(i * 2, i * 2 + 2), 16);
  try {
    return evmAddress(bytes);
  } finally {
    wipe(bytes);
  }
}

function readBox(): PrivateBox | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(STORE);
  if (!raw) return null;
  try {
    const box = JSON.parse(raw) as PrivateBox;
    if (!box?.box || !box.salt) return null;
    return box;
  } catch {
    return null;
  }
}

function writeBox(box: PrivateBox) {
  localStorage.setItem(STORE, JSON.stringify(box));
}

export function portalExists(): boolean {
  return readBox() !== null;
}

export function forgetPortal() {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(STORE);
}

function parseRaw(text: string): Raw {
  const raw = JSON.parse(text) as Raw;
  if (raw?.v !== 1 || typeof raw.solana !== "string" || typeof raw.evm !== "string" || !Array.isArray(raw.vaults)) {
    throw new Error("This portal cannot be read.");
  }
  return raw;
}

function toView(raw: Raw): PortalView {
  return {
    solana: solanaAddress(raw.solana),
    evm: evmFromStored(raw.evm),
    vaults: raw.vaults.map((row) => {
      if (row.kind === "note") {
        return { id: row.id, name: row.name, kind: row.kind, address: "", preview: row.secret.slice(0, 180) };
      }
      const address = row.kind === "solana" ? solanaAddress(row.secret) : evmFromStored(row.secret);
      return { id: row.id, name: row.name, kind: row.kind, address, preview: "" };
    }),
  };
}

function session(raw: Raw, passphrase: string): PortalSession {
  let data = raw;
  let pass = passphrase;
  let open = true;
  const guard = () => {
    if (!open) throw new Error("The portal is locked.");
  };
  return {
    view: () => {
      guard();
      return toView(data);
    },
    reveal: (id: string) => {
      guard();
      if (id === "solana") return secret58(data.solana);
      if (id === "evm") return `0x${data.evm}`;
      const row = data.vaults.find((item) => item.id === id);
      if (!row) throw new Error("That vault is not in here.");
      if (row.kind === "solana") return secret58(row.secret);
      if (row.kind === "evm") return `0x${row.secret}`;
      return row.secret;
    },
    addVault: async (input) => {
      guard();
      if (data.vaults.length >= MAX_INNER) throw new Error("This portal already holds 12 vaults.");
      const name = input.name.trim().slice(0, 40);
      if (name.length < 1) throw new Error("Name the vault.");
      let secret = "";
      if (input.kind === "note") {
        secret = (input.note || "").trim().slice(0, 500);
        if (!secret) throw new Error("Write what this vault holds.");
      } else if (input.kind === "solana") {
        const kp = Keypair.generate();
        secret = b64(kp.secretKey);
        kp.secretKey.fill(0);
      } else {
        const bytes = freshEvm();
        secret = hex(bytes);
        wipe(bytes);
      }
      data = {
        ...data,
        vaults: [...data.vaults, { id: crypto.randomUUID(), name, kind: input.kind, secret }],
      };
      const box = await sealText(JSON.stringify(data), pass);
      writeBox(box);
      return toView(data);
    },
    lock: () => {
      open = false;
      pass = "";
      data = { v: 1, solana: "", evm: "", vaults: [] };
    },
  };
}

async function drawRaw(): Promise<Raw> {
  const kp = Keypair.generate();
  const solana = b64(kp.secretKey);
  kp.secretKey.fill(0);
  const evmBytes = freshEvm();
  const evm = hex(evmBytes);
  wipe(evmBytes);
  return { v: 1, solana, evm, vaults: [] };
}

export async function createPortal(passphrase: string, confirm: string): Promise<PortalSession> {
  if (passphrase !== confirm) throw new Error("The two passphrases do not match.");
  if (portalExists()) throw new Error("A portal is already on this phone. Open it, or forget it first.");
  const raw = await drawRaw();
  const box = await sealText(JSON.stringify(raw), passphrase);
  writeBox(box);
  return session(raw, passphrase);
}

export async function openPortal(passphrase: string): Promise<PortalSession> {
  const box = readBox();
  if (!box) throw new Error("There is no portal on this phone.");
  const text = await openText(box, passphrase);
  let raw: Raw;
  try {
    raw = parseRaw(text);
  } catch {
    throw new Error("This portal cannot be read.");
  }
  return session(raw, passphrase);
}
