/** SHA-512 log. Every 100th entry is signed with ML-DSA-65. The public key is what a verifier uses. */

import { sha512 } from "@noble/hashes/sha2.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

const LOG = "senda.agent.audit.log";
const KEY = "senda.agent.audit.mldsa65";

export type AuditEntry = { n: number; prev: string; body: string; hash: string };
export type AuditCheckpoint = { at: number; hash: string; publicKey: string; signature: string };
type DeskKey = { publicKey: string; secretKey: string };

export function checkpointDue(n: number): boolean {
  return n > 0 && n % 100 === 0;
}

export function entryHash(n: number, prev: string, body: string): string {
  const text = `${n}\n${prev}\n${body}`;
  return hex(sha512(new TextEncoder().encode(text)));
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function unhex(text: string): Uint8Array {
  const out = new Uint8Array(text.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16);
  return out;
}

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

export function loadAudit(): AuditEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(LOG) || "[]") as AuditEntry[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function saveAudit(rows: AuditEntry[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(LOG, JSON.stringify(rows.slice(-400)));
}

function deskKey(): DeskKey {
  const existing = localStorage.getItem(KEY);
  if (existing) return JSON.parse(existing) as DeskKey;
  const next = ml_dsa65.keygen();
  const row = { publicKey: b64(next.publicKey), secretKey: b64(next.secretKey) };
  localStorage.setItem(KEY, JSON.stringify(row));
  return row;
}

export function auditPublicKey(): string {
  if (typeof localStorage === "undefined") return "";
  return deskKey().publicKey;
}

/** Sign one checkpoint. A changed hash does not verify. */
export function signCheckpoint(hash: string): AuditCheckpoint {
  const key = deskKey();
  const message = new TextEncoder().encode(hash);
  const signature = ml_dsa65.sign(message, unb64(key.secretKey));
  return { at: 0, hash, publicKey: key.publicKey, signature: b64(signature) };
}

export function verifyCheckpoint(row: AuditCheckpoint): boolean {
  try {
    return ml_dsa65.verify(unb64(row.signature), new TextEncoder().encode(row.hash), unb64(row.publicKey));
  } catch {
    return false;
  }
}

export function appendAudit(body: string): { entry: AuditEntry; checkpoint: AuditCheckpoint | null } {
  const rows = loadAudit();
  const prev = rows.at(-1)?.hash || "0".repeat(128);
  const n = (rows.at(-1)?.n || 0) + 1;
  const hash = entryHash(n, prev, body);
  const entry = { n, prev, body, hash };
  rows.push(entry);
  saveAudit(rows);
  if (!checkpointDue(n) || typeof localStorage === "undefined") return { entry, checkpoint: null };
  const checkpoint = { ...signCheckpoint(hash), at: n };
  const book = JSON.parse(localStorage.getItem("senda.agent.audit.checkpoints") || "[]") as AuditCheckpoint[];
  localStorage.setItem("senda.agent.audit.checkpoints", JSON.stringify([...book, checkpoint].slice(-20)));
  return { entry, checkpoint };
}
