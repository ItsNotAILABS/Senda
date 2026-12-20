/** What this login holds. The chain payment is already in Account 2. This book only says who may use it. */

import { creditOnce, walletOf } from "@/lib/user-hold";

async function sql() {
  const { getSql } = await import("@/lib/db");
  return getSql();
}

export async function holdOpen(row: {
  userId: string;
  product: string;
  id: string;
  cents: number;
  rail: string;
  payer: string;
  destination: string;
}): Promise<boolean> {
  if (!row.userId || !row.product) return false;
  const ruled = creditOnce(row.cents, false);
  if (!ruled.ok || !ruled.applied) return false;
  const db = await sql();
  const wallet = walletOf(row.payer);
  if (wallet) {
    await db`
      insert into user_wallet (user_id, wallet) values (${row.userId}, ${wallet})
      on conflict do nothing
    `;
  }
  const inserted = await db<{ id: string }>`
    insert into user_receipt (id, user_id, product, rail, payer, destination, cents)
    values (${row.id}, ${row.userId}, ${row.product}, ${row.rail}, ${row.payer}, ${row.destination}, ${row.cents})
    on conflict (id) do nothing
    returning id
  `;
  if (!inserted.length) return false;
  await db`
    insert into user_hold (user_id, product, bought_cents) values (${row.userId}, ${row.product}, ${row.cents})
    on conflict (user_id, product) do update set bought_cents = user_hold.bought_cents + ${row.cents}
  `;
  return true;
}

export async function holdSpend(userId: string, product: string, cents: number): Promise<void> {
  if (!userId || !(cents > 0)) return;
  const db = await sql();
  await db`
    update user_hold set spent_cents = spent_cents + ${cents}
    where user_id = ${userId} and product = ${product} and bought_cents - spent_cents >= ${cents}
  `;
}

export async function holdRefund(userId: string, product: string, cents: number): Promise<void> {
  if (!userId || !(cents > 0)) return;
  const db = await sql();
  await db`
    update user_hold set spent_cents = greatest(0, spent_cents - ${cents})
    where user_id = ${userId} and product = ${product}
  `;
}

export async function listHolds(userId: string) {
  const db = await sql();
  const holds = await db<{ product: string; bought_cents: number; spent_cents: number }>`
    select product, bought_cents, spent_cents from user_hold where user_id = ${userId} order by product
  `;
  const wallets = await db<{ wallet: string }>`
    select wallet from user_wallet where user_id = ${userId} order by wallet
  `;
  return {
    holds: holds.map((row) => ({
      product: row.product,
      boughtCents: Number(row.bought_cents) || 0,
      spentCents: Number(row.spent_cents) || 0,
    })),
    wallets: wallets.map((row) => row.wallet),
  };
}
