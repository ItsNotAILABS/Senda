/** One book for money that stayed with Senda. A row is written only after the rail confirms it. */

import { getSessionUser } from "@/lib/auth/verify.server";
import { moneyDoor } from "@/lib/money/doors";
import { sessionOnStack, settleOnStack } from "@/lib/stack-rule.server";
import { stripeClient } from "@/lib/money/stripe.server";

async function sql() {
  const { getSql } = await import("@/lib/db");
  return getSql();
}

export async function writeBook(row: {
  id: string;
  door: string;
  userId: string;
  payer: string;
  destination: string;
  cents: number;
  opens: string;
}): Promise<boolean> {
  const ruled = await settleOnStack({ id: row.id, door: row.door, cents: row.cents, confirmed: true, seen: false });
  if (!ruled.ok || !ruled.applied) throw new Error(ruled.ok ? "That payment was already written." : "That payment is not a Senda receipt.");
  if (!moneyDoor(row.door)) throw new Error("That door is not on the money map.");
  const db = await sql();
  const inserted = await db<{ id: string }>`
    insert into money_book (id, door, user_id, payer, destination, cents, opens)
    values (${row.id}, ${row.door}, ${row.userId}, ${row.payer}, ${row.destination}, ${row.cents}, ${row.opens})
    on conflict (id) do nothing
    returning id
  `;
  return inserted.length > 0;
}

export async function recordCardPaid(sessionId: string) {
  const stripe = stripeClient();
  if (!stripe) throw new Error("The card door is not plugged in. USDC does not use it.");
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  const cents = Math.round(Number(session.amount_total || 0));
  const named = await sessionOnStack(session.payment_status === "paid", session.metadata?.desk || "", cents);
  if (!named.ok) throw new Error(named.reason === "not paid" ? "Stripe has not paid that session." : "That charge is not a card door.");
  const door = named.door;
  const known = moneyDoor(door);
  const user = await getSessionUser().catch(() => null);
  const applied = await writeBook({
    id: session.id,
    door,
    userId: user?.id || "",
    payer: session.customer_details?.email || session.metadata?.wallet || "card",
    destination: "stripe",
    cents,
    opens: known?.opens || "",
  });
  return { applied, door, cents, destination: "stripe" };
}
