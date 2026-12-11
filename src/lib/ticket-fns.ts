/** Ticket payments the house can see. The secret never arrives. */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import nacl from "tweetnacl";
import { z } from "zod";
import { acceptPay, statement, type TicketPay } from "@/lib/ticket-book";

const FILE = "data/ticket-pays.json";
const USDC = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const TOKEN = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const ATA = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");

async function load(): Promise<TicketPay[]> {
  try {
    const raw = JSON.parse(await readFile(FILE, "utf8")) as TicketPay[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

async function save(rows: TicketPay[]): Promise<void> {
  await mkdir("data", { recursive: true });
  await writeFile(FILE, JSON.stringify(rows));
}

async function heldCents(ticket: string): Promise<number> {
  const owner = new PublicKey(ticket);
  const ata = PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN.toBuffer(), USDC.toBuffer()], ATA)[0];
  const res = await fetch("https://api.mainnet-beta.solana.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTokenAccountBalance", params: [ata.toBase58()] }),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await res.json()) as { result?: { value?: { amount?: string } } };
  return Math.floor(Number(body.result?.value?.amount || 0) / 10_000);
}

export const ticketOpen = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ ticket: z.string().min(32).max(64) }).parse(input))
  .handler(async ({ data }) => {
    const rows = (await load()).filter((row) => row.ticket === data.ticket && !row.settled);
    return { pays: rows.map((row) => ({ receiver: row.receiver, cents: row.cents, at: row.at })) };
  });

export const ticketPay = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ ticket: z.string().min(32), receiver: z.string().min(32), cents: z.number().int().positive(), at: z.number().int(), sig: z.string().min(20) }).parse(input),
  )
  .handler(async ({ data }) => {
    const msg = new TextEncoder().encode(statement(data.ticket, data.receiver, data.cents, data.at));
    const sig = Buffer.from(data.sig, "base64");
    const pub = new PublicKey(data.ticket).toBytes();
    if (sig.length !== nacl.sign.signatureLength || !nacl.sign.detached.verify(msg, sig, pub)) {
      return { ok: false as const, error: "The ticket did not sign that statement." };
    }
    const held = await heldCents(data.ticket);
    const rows = await load();
    const next = acceptPay(held, rows.filter((row) => row.ticket === data.ticket), { ...data, settled: false });
    if ("error" in next) return { ok: false as const, error: next.error };
    await save([...rows.filter((row) => row.ticket !== data.ticket), ...next.pays]);
    return { ok: true as const, claimable: held - next.pays.filter((row) => !row.settled).reduce((sum, row) => sum + row.cents, 0) };
  });

export const ticketSettle = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ ticket: z.string().min(32), signature: z.string().min(32) }).parse(input))
  .handler(async ({ data }) => {
    const rows = await load();
    await save(rows.map((row) => (row.ticket === data.ticket && !row.settled ? { ...row, settled: true } : row)));
    return { ok: true as const };
  });
