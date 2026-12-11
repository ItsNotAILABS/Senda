/** Tier B notes. The book is counts and spent hashes. Tier C checks the Coffer pool and does not record it. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  DENOMS,
  assertEpoch,
  assertPrivateBook,
  bytesToBig,
  emptyBook,
  epochNow,
  isDenom,
  markSpent,
  outstanding,
  reserve,
  signBlind,
  unpackNote,
  verify,
  type Book,
  type MintSecret,
} from "@/lib/ecash";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDC_DEV = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
const DIR = "/workspace/data";
const KEYS = `${DIR}/ecash-mint.json`;
const BOOK = `${DIR}/ecash-book.json`;

type StoredKey = MintSecret & { denom: number; epoch: number };

async function apiKey(): Promise<string> {
  const env = (process.env.COFFER_API_KEY || "").trim();
  if (env) return env;
  try {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile("/workspace/artifacts/senda-treasury-keys.txt", "utf8");
    return text.match(/COFFER API KEY\n(\S+)/)?.[1] ?? "";
  } catch {
    return "";
  }
}

async function poolSnapshot(): Promise<{ usd: number; wallets: number; network: string }> {
  const token = await apiKey();
  if (!token) return { usd: 0, wallets: 0, network: "none" };
  const listed = await fetch("https://coffer.pocketnova.app/v1/wallets", {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(12000),
  });
  const body = (await listed.json().catch(() => ({}))) as { wallets?: { id?: string; network?: string }[] };
  const wallets = (body.wallets ?? []).filter((item) => item.id);
  if (!wallets.length) return { usd: 0, wallets: 0, network: "none" };
  const balances = await Promise.all(
    wallets.map(async (item) => {
      const bal = await fetch(`https://coffer.pocketnova.app/v1/wallets/${item.id}/balance`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12000),
      });
      const parsed = (await bal.json().catch(() => ({}))) as { tokens?: { mint?: string; uiAmount?: number }[] };
      const usdc = parsed.tokens?.find((row) => row.mint === USDC || row.mint === USDC_DEV);
      return { usd: Number(usdc?.uiAmount || 0), network: item.network || "unknown" };
    }),
  );
  const usd = balances.reduce((sum, row) => sum + row.usd, 0);
  const network = balances.some((row) => row.network === "mainnet-beta" && row.usd > 0) ? "mainnet" : wallets.some((row) => row.network === "mainnet-beta") ? "mainnet" : "devnet";
  return { usd, wallets: wallets.length, network };
}

function freshKey(denom: number, epoch: number, generate: typeof import("node:crypto").generateKeyPairSync): StoredKey {
  const { privateKey } = generate("rsa", { modulusLength: 2048, publicExponent: 65537 });
  const jwk = privateKey.export({ format: "jwk" }) as { n: string; e: string; d: string };
  const num = (part: string) => BigInt("0x" + Buffer.from(part, "base64url").toString("hex")).toString();
  return { denom, epoch, n: num(jwk.n), e: num(jwk.e), d: num(jwk.d) };
}

async function keysFor(epoch: number): Promise<StoredKey[]> {
  const { mkdir, readFile, writeFile } = await import("node:fs/promises");
  const { generateKeyPairSync } = await import("node:crypto");
  await mkdir(DIR, { recursive: true });
  let rows: StoredKey[] = [];
  try {
    rows = JSON.parse(await readFile(KEYS, "utf8")) as StoredKey[];
    if (!Array.isArray(rows)) rows = [];
  } catch {
    rows = [];
  }
  let changed = false;
  for (const denom of DENOMS) {
    if (!rows.some((row) => row.denom === denom && row.epoch === epoch)) {
      rows.push(freshKey(denom, epoch, generateKeyPairSync));
      changed = true;
    }
  }
  if (changed) await writeFile(KEYS, JSON.stringify(rows));
  return rows.filter((row) => row.epoch === epoch);
}

async function loadBook(): Promise<Book> {
  const { readFile } = await import("node:fs/promises");
  try {
    const book = JSON.parse(await readFile(BOOK, "utf8")) as Book;
    assertPrivateBook(book);
    return book;
  } catch (error) {
    if (error instanceof Error && /field it must not|names a party|spent mark|denomination/.test(error.message)) throw error;
    return emptyBook();
  }
}

async function saveBook(book: Book): Promise<void> {
  assertPrivateBook(book);
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir(DIR, { recursive: true });
  await writeFile(BOOK, JSON.stringify(book));
}

export async function noteStatus() {
  const epoch = epochNow();
  const rows = await keysFor(epoch);
  const book = await loadBook();
  const pool = await poolSnapshot();
  return {
    epoch,
    expiresAt: (epoch + 1) * 7 * 24 * 60 * 60 * 1000,
    backingUsd: pool.usd,
    wallets: pool.wallets,
    network: pool.network,
    outstandingUsd: outstanding(book),
    issued: book.issued,
    redeemed: book.redeemed,
    spent: book.spent,
    keys: rows.map((row) => ({ denom: row.denom, n: row.n, e: row.e })),
  };
}

export const ecashInfo = createServerFn({ method: "GET" }).handler(async () => noteStatus());

export async function noteIssue(blinded: string, denom: number) {
  if (!isDenom(denom)) throw new Error("That denomination is not issued.");
  const epoch = epochNow();
  const key = (await keysFor(epoch)).find((row) => row.denom === denom);
  if (!key) throw new Error("This week has no mint.");
  const backingUsd = (await poolSnapshot()).usd;
  const book = reserve(await loadBook(), backingUsd, denom);
  await saveBook(book);
  const signed = signBlind(BigInt(blinded), key);
  return { signed: signed.toString(), epoch };
}

export const ecashIssue = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ blinded: z.string().regex(/^\d+$/), denom: z.number() }).parse(input))
  .handler(async ({ data }) => noteIssue(data.blinded, data.denom));

export const ecashRedeem = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ note: z.string().min(20).max(4000) }).parse(input))
  .handler(async ({ data }) => {
    const opened = unpackNote(data.note);
    if (!opened) throw new Error("That is not a note.");
    assertEpoch(opened.epoch, Date.now());
    const key = (await keysFor(opened.epoch)).find((row) => row.denom === opened.denom);
    if (!key || !verify(opened.serial, opened.sig, key)) throw new Error("Forged. Nothing was spent.");
    const { createHash } = await import("node:crypto");
    const serialHash = createHash("sha256").update(opened.serial).digest("hex");
    if (bytesToBig(opened.serial) === 0n) throw new Error("Forged. Nothing was spent.");
    const book = markSpent(await loadBook(), serialHash, opened.denom);
    await saveBook(book);
    return { ok: true as const, denom: opened.denom };
  });

export async function noteReissue(note: string, blinds: { blinded: string; denom: number }[]) {
  const opened = unpackNote(note);
  if (!opened) throw new Error("That is not a note.");
  assertEpoch(opened.epoch, Date.now());
  const keys = await keysFor(opened.epoch);
  const spentKey = keys.find((row) => row.denom === opened.denom);
  if (!spentKey || !verify(opened.serial, opened.sig, spentKey)) throw new Error("Forged. Nothing was spent.");
  const sum = blinds.reduce((total, blind) => total + blind.denom, 0);
  if (sum !== opened.denom) throw new Error("The new notes do not match.");
  const signing = blinds.map((blind) => {
    if (!isDenom(blind.denom)) throw new Error("That denomination is not issued.");
    const key = keys.find((row) => row.denom === blind.denom);
    if (!key) throw new Error("This week has no mint.");
    return key;
  });
  const { createHash } = await import("node:crypto");
  const serialHash = createHash("sha256").update(opened.serial).digest("hex");
  if (bytesToBig(opened.serial) === 0n) throw new Error("Forged. Nothing was spent.");
  let book = markSpent(await loadBook(), serialHash, opened.denom);
  const backingUsd = (await poolSnapshot()).usd;
  for (const row of blinds) book = reserve(book, backingUsd, row.denom);
  await saveBook(book);
  const signed = blinds.map((blind, index) => signBlind(BigInt(blind.blinded), signing[index]).toString());
  return { signed, epoch: opened.epoch, denom: opened.denom };
}

export const ecashReissue = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        note: z.string().min(20).max(4000),
        blinds: z.array(z.object({ blinded: z.string().regex(/^\d+$/), denom: z.number() })).min(1).max(8),
      })
      .parse(input),
  )
  .handler(async ({ data }) => noteReissue(data.note, data.blinds));
