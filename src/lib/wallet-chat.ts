/** Off-chain wallet chat. The wallet signs the text. The server checks the signature and stores the words. It can read them. This is not end-to-end. */

import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import nacl from "tweetnacl";
import { z } from "zod";

const FILE = "/workspace/data/wallet-chat.json";

type Row = { id: string; from: string; to: string; text: string; at: string; sig: string };

function verify(address: string, message: string, signature: string): boolean {
  try {
    const sig = Buffer.from(signature, "base64");
    if (sig.length !== 64) return false;
    return nacl.sign.detached.verify(new TextEncoder().encode(message), sig, new PublicKey(address).toBytes());
  } catch {
    return false;
  }
}

async function readRows(): Promise<Row[]> {
  const { readFile } = await import("node:fs/promises");
  try {
    const rows = JSON.parse(await readFile(FILE, "utf8")) as Row[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function writeRows(rows: Row[]): Promise<void> {
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir("/workspace/data", { recursive: true });
  await writeFile(FILE, JSON.stringify(rows.slice(-400)));
}

export const openChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(48), signature: z.string().min(40) }).parse(input))
  .handler(async ({ data }) => {
    const message = `Senda chat open\n${data.address}`;
    if (!verify(data.address, message, data.signature)) throw new Error("That signature is not this address. The chat stayed closed.");
    return { ok: true as const };
  });

export const postChat = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      from: z.string().min(32).max(48),
      to: z.string().min(32).max(48),
      text: z.string().trim().min(1).max(400),
      at: z.string().min(10).max(40),
      signature: z.string().min(40),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    if (data.from === data.to) throw new Error("That is your own address.");
    try {
      new PublicKey(data.to);
    } catch {
      throw new Error("That is not a Solana address.");
    }
    const message = `Senda chat\n${data.from}\n${data.to}\n${data.text}\n${data.at}`;
    if (!verify(data.from, message, data.signature)) throw new Error("The wallet signature did not match the message. Nothing was stored.");
    const rows = await readRows();
    if (rows.some((row) => row.sig === data.signature)) return { ok: true as const };
    const last = [...rows].reverse().find((row) => row.from === data.from);
    if (last && Date.now() - Date.parse(last.at) < 2000) throw new Error("Wait a moment.");
    rows.push({ id: data.signature.slice(0, 16), from: data.from, to: data.to, text: data.text, at: data.at, sig: data.signature });
    await writeRows(rows);
    return { ok: true as const };
  });

export const readChat = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ address: z.string().min(32).max(48), signature: z.string().min(40) }).parse(input))
  .handler(async ({ data }) => {
    const message = `Senda chat open\n${data.address}`;
    if (!verify(data.address, message, data.signature)) throw new Error("Sign in again. The thread was not opened.");
    const rows = await readRows();
    return rows
      .filter((row) => row.from === data.address || row.to === data.address)
      .map(({ from, to, text, at }) => ({ from, to, text, at }));
  });
