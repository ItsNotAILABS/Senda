/** The wallet signs one line. The ledger is that wallet, not the phone. */

import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { creditKind, creditMessage, type CreditAccount } from "@/lib/credit-book";

const wallet = z.string().min(32).max(48);
const sig = z.string().min(80).max(120);

function asWallet(value: string): string {
  return new PublicKey(value).toBase58();
}

async function sql() {
  const { getSql } = await import("@/lib/db");
  return getSql();
}

async function verify(owner: string, signature: string): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    "raw",
    new PublicKey(owner).toBytes() as BufferSource,
    { name: "Ed25519" } as AlgorithmIdentifier,
    false,
    ["verify"],
  );
  const raw = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
  return crypto.subtle.verify(
    { name: "Ed25519" } as AlgorithmIdentifier,
    key,
    raw as BufferSource,
    new TextEncoder().encode(creditMessage(owner)),
  );
}

function rowOf(walletId: string, kind: string, bought: number, spent: number): CreditAccount {
  return {
    wallet: walletId,
    kind: kind === "founder" ? "founder" : "metered",
    boughtCents: bought,
    spentCents: spent,
  };
}

async function readRow(id: string): Promise<CreditAccount | null> {
  const db = await sql();
  const rows = await db<{ kind: string; bought_cents: number; spent_cents: number }>`
    select kind, bought_cents, spent_cents from wallet_credit where wallet = ${id}
  `;
  const row = rows[0];
  if (!row) return null;
  return rowOf(id, row.kind, Number(row.bought_cents) || 0, Number(row.spent_cents) || 0);
}

export const claimCredit = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet, sig }).parse(input))
  .handler(async ({ data }): Promise<CreditAccount> => {
    const id = asWallet(data.wallet);
    const ok = await verify(id, data.sig);
    if (!ok) throw new Error("That signature is not this wallet. Credit was not opened.");
    const kind = creditKind(id);
    const db = await sql();
    await db`
      insert into wallet_credit (wallet, kind)
      values (${id}, ${kind})
      on conflict (wallet) do update set kind = excluded.kind
    `;
    const row = await readRow(id);
    if (!row) throw new Error("The credit account did not save.");
    return row;
  });

export const readCredit = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet }).parse(input))
  .handler(async ({ data }) => readRow(asWallet(data.wallet)));

export const applyCardCredit = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet, session: z.string().min(8).max(120), cents: z.number().int().min(50).max(1_000_000) }).parse(input))
  .handler(async ({ data }) => {
    const id = asWallet(data.wallet);
    const db = await sql();
    const seen = await db<{ session: string }>`select session from credit_receipt where session = ${data.session}`;
    if (seen.length) return { applied: false as const, secret: "", account: await readRow(id) };
    const secret = crypto.randomUUID().replace(/-/g, "");
    await db`
      insert into wallet_credit (wallet, kind, spend_secret) values (${id}, ${creditKind(id)}, ${secret})
      on conflict (wallet) do update set spend_secret = case when wallet_credit.spend_secret = '' then excluded.spend_secret else wallet_credit.spend_secret end
    `;
    await db`update wallet_credit set bought_cents = bought_cents + ${data.cents} where wallet = ${id}`;
    await db`insert into credit_receipt (session, wallet, cents) values (${data.session}, ${id}, ${data.cents})`;
    const held = await db<{ spend_secret: string }>`select spend_secret from wallet_credit where wallet = ${id}`;
    return { applied: true as const, secret: held[0]?.spend_secret || secret, account: await readRow(id) };
  });

export const spendCredit = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet, cents: z.number().int().min(1).max(10_000), secret: z.string().min(16).max(80) }).parse(input))
  .handler(async ({ data }) => {
    const id = asWallet(data.wallet);
    const db = await sql();
    const rows = await db<{ kind: string; bought_cents: number; spent_cents: number; spend_secret: string }>`
      select kind, bought_cents, spent_cents, spend_secret from wallet_credit where wallet = ${id}
    `;
    const row = rows[0];
    if (!row || row.spend_secret !== data.secret) return { ok: false as const, why: "This browser cannot spend that wallet." };
    const account = rowOf(id, row.kind, Number(row.bought_cents) || 0, Number(row.spent_cents) || 0);
    if (account.kind === "founder") return { ok: true as const, left: null, account };
    if (account.boughtCents - account.spentCents < data.cents) {
      return { ok: false as const, why: "This wallet does not have that much credit.", account };
    }
    await db`update wallet_credit set spent_cents = spent_cents + ${data.cents} where wallet = ${id} and spend_secret = ${data.secret}`;
    const next = await readRow(id);
    return { ok: true as const, left: next ? Math.max(0, next.boughtCents - next.spentCents) / 100 : 0, account: next };
  });
