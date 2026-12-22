/** SENDA-BILL-1. Seven lines, in this order, in every language. */

import { PublicKey } from "@solana/web3.js";

export const SCHEMA = "SENDA-BILL-1";
export const GENESIS = "0".repeat(128);

const KINDS = new Set(["platform", "third-party"]);

export type BillV1 = {
  kind: "platform" | "third-party";
  agent: string;
  payTo: string;
  amount: string;
  resource: string;
  transaction: string;
};

export function atomsFromUsd(usd: string): string | { error: string } {
  const text = usd.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return { error: "Price the bill in cents." };
  const [whole, frac = ""] = text.split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isInteger(cents) || cents < 1 || cents > 10_000) return { error: "An exact bill is $0.01 to $100." };
  return String(cents * 10_000);
}

const ALPH = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function b58decode(text: string): Uint8Array | null {
  if (!text || [...text].some((ch) => !ALPH.includes(ch))) return null;
  let zeros = 0;
  while (text[zeros] === "1") zeros += 1;
  let n = 0n;
  for (const ch of text) n = n * 58n + BigInt(ALPH.indexOf(ch));
  let hex = n.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  const body = n === 0n ? new Uint8Array() : Uint8Array.from(hex.match(/../g)!.map((byte) => Number.parseInt(byte, 16)));
  const out = new Uint8Array(zeros + body.length);
  out.set(body, zeros);
  return out;
}

function b58encode(bytes: Uint8Array): string {
  let n = 0n;
  for (const byte of bytes) n = (n << 8n) + BigInt(byte);
  let out = "";
  while (n > 0n) {
    out = ALPH[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const byte of bytes) {
    if (byte !== 0) break;
    out = `1${out}`;
  }
  return out;
}

function address(text: string, size: number, label: string): string | { error: string } {
  const raw = b58decode(text.trim());
  if (!raw || raw.length !== size) return { error: label };
  const canonical = b58encode(raw);
  if (size === 32) {
    try {
      if (new PublicKey(canonical).toBase58() !== canonical) return { error: label };
    } catch {
      return { error: label };
    }
  }
  return canonical;
}

export function writeBill(input: BillV1): { ok: true; body: string } | { ok: false; line: string } {
  if (!KINDS.has(input.kind)) return { ok: false, line: "The bill is platform or third-party." };
  const agent = input.agent.trim();
  if (agent.length < 1 || agent.length > 48 || /[^\x20-\x7e]/.test(agent)) return { ok: false, line: "Name the agent." };
  const pay = address(input.payTo, 32, "The payee is not a Solana address.");
  if (typeof pay !== "string") return { ok: false, line: pay.error };
  if (!/^\d+$/.test(input.amount) || Number(input.amount) < 10_000 || Number(input.amount) > 100_000_000 || Number(input.amount) % 10_000 !== 0) {
    return { ok: false, line: "The amount is whole cents, from one cent to $100." };
  }
  const resource = input.resource.trim();
  if (!resource.startsWith("/") || resource.length < 2 || resource.length > 64 || /[\s]/.test(resource)) return { ok: false, line: "The resource path has to start with /." };
  const transaction = input.transaction.trim();
  let signature = "";
  if (transaction) {
    if (/^[0-9a-f]{64}$/.test(transaction)) {
      signature = transaction;
    } else {
      const sig = address(transaction, 64, "The signature is not a Solana signature.");
      if (typeof sig !== "string") return { ok: false, line: sig.error };
      signature = sig;
    }
  }
  const body = [SCHEMA, input.kind, agent, pay, input.amount, resource, signature].join("\n");
  return { ok: true, body };
}

export function readBill(body: string): BillV1 | { error: string } {
  const lines = body.split("\n");
  if (lines.length !== 7 || lines[0] !== SCHEMA) return { error: "This is not a SENDA-BILL-1." };
  const written = writeBill({
    kind: lines[1] as BillV1["kind"],
    agent: lines[2],
    payTo: lines[3],
    amount: lines[4],
    resource: lines[5],
    transaction: lines[6],
  });
  if (!written.ok) return { error: written.line };
  if (written.body !== body) return { error: "The bill was not canonical." };
  return { kind: lines[1] as BillV1["kind"], agent: lines[2], payTo: lines[3], amount: lines[4], resource: lines[5], transaction: lines[6] };
}

export type ChainRow = { n: number; prev: string; body: string; hash: string };

export function verifyChain(rows: ChainRow[], hashOf: (n: number, prev: string, body: string) => string): { ok: true } | { ok: false; line: string } {
  let prev = GENESIS;
  for (const row of rows) {
    if (row.n < 1 || row.prev !== prev) return { ok: false, line: `Entry ${row.n} does not follow the one before it.` };
    const hash = hashOf(row.n, row.prev, row.body);
    if (hash !== row.hash) return { ok: false, line: `Entry ${row.n} does not hash to what it claims.` };
    const bill = readBill(row.body);
    if ("error" in bill) return { ok: false, line: bill.error };
    prev = row.hash;
  }
  return { ok: true };
}
