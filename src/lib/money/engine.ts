/** The settlement rule. Cash stays where it landed. Usage opens for the same cents. A replay does not open it twice. */

export const SETTLE_DOORS = {
  "grok-usdc": { destination: "Senda wallet", opens: "grok" },
  "grok-sol": { destination: "Senda SOL", opens: "grok" },
  "grok-card": { destination: "stripe", opens: "grok" },
  "fund-card": { destination: "stripe", opens: "stripe-only" },
  "card-form": { destination: "stripe", opens: "stripe-only" },
} as const;

export type SettleDoor = keyof typeof SETTLE_DOORS;

const MAX_CENTS = 1_000_000_00;

export type SettleInput = {
  door: string;
  cents: number;
  confirmed: boolean;
  seen: boolean;
};

export type SettleResult =
  | { ok: true; applied: true; destination: string; opens: string; opensCents: number; receivedCents: number }
  | { ok: true; applied: false; reason: "replay" }
  | { ok: false; reason: "not confirmed" | "empty" | "unknown door" };

export function settle(input: SettleInput): SettleResult {
  if (input.confirmed !== true) return { ok: false, reason: "not confirmed" };
  if (!Number.isInteger(input.cents) || input.cents < 1 || input.cents > MAX_CENTS) return { ok: false, reason: "empty" };
  const door = SETTLE_DOORS[input.door as SettleDoor];
  if (!door) return { ok: false, reason: "unknown door" };
  if (input.seen === true) return { ok: true, applied: false, reason: "replay" };
  return {
    ok: true,
    applied: true,
    destination: door.destination,
    opens: door.opens,
    opensCents: input.cents,
    receivedCents: input.cents,
  };
}

/** Usage goes down. The cash does not move. */
export function spend(leftCents: number, cents: number): { ok: true; leftCents: number; cashMoved: false } | { ok: false; reason: "empty" | "short"; leftCents: number } {
  if (!Number.isInteger(leftCents) || leftCents < 0 || !Number.isInteger(cents) || cents < 1) {
    return { ok: false, reason: "empty", leftCents: Number.isInteger(leftCents) ? leftCents : 0 };
  }
  if (cents > leftCents) return { ok: false, reason: "short", leftCents };
  return { ok: true, leftCents: leftCents - cents, cashMoved: false };
}

/** A paid Stripe session names a door. It does not open Grok by itself. */
export function sessionDoor(
  paid: boolean,
  desk: string,
  cents: number,
): { ok: true; door: "grok-card" | "fund-card" | "card-form"; cents: number; lands: "stripe" } | { ok: false; reason: "not paid" | "empty" | "unknown desk" } {
  if (paid !== true) return { ok: false, reason: "not paid" };
  if (!Number.isInteger(cents) || cents < 1) return { ok: false, reason: "empty" };
  if (desk === "model") return { ok: true, door: "grok-card", cents, lands: "stripe" };
  if (desk === "fund") return { ok: true, door: "fund-card", cents, lands: "stripe" };
  if (desk === "card" || desk === "") return { ok: true, door: "card-form", cents, lands: "stripe" };
  return { ok: false, reason: "unknown desk" };
}
