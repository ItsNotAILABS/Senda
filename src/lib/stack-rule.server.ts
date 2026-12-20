/** The server asks the stack. These rules are not decided again in the desk. */

import { pyJson } from "@/lib/host-engine";

export type StackSettle =
  | { ok: true; applied: true; destination: string; opens: string; opensCents: number; receivedCents: number }
  | { ok: true; applied: false; reason: string }
  | { ok: false; reason: string };

export function settleOnStack(input: { id: string; door: string; cents: number; confirmed: boolean; seen: boolean }) {
  return pyJson("senda_settle", JSON.stringify(input)) as Promise<StackSettle>;
}

export function spendOnStack(leftCents: number, cents: number) {
  return pyJson("senda_settle", JSON.stringify({ leftCents, cents })) as Promise<
    { ok: true; leftCents: number; cashMoved: false } | { ok: false; reason: string; leftCents?: number }
  >;
}

export function sessionOnStack(paid: boolean, desk: string, cents: number) {
  return pyJson("senda_plug", JSON.stringify({ paid, desk, cents })) as Promise<
    { ok: true; door: string; cents: number; lands: string } | { ok: false; reason: string }
  >;
}

export function orderOnStack(kind: string) {
  return pyJson("senda_orders", JSON.stringify({ kind })) as Promise<{
    ok: boolean;
    ask?: boolean;
    rail?: string;
    live?: boolean;
    feeBps?: number;
    why?: string;
    error?: string;
  }>;
}

export function dcaOnStack(input: {
  usd: number;
  rounds: number;
  everyDays: number;
  strategy: "time" | "band";
  minUsd?: number | null;
  maxUsd?: number | null;
}) {
  return pyJson("senda_orders", JSON.stringify({ op: "dca", ...input })) as Promise<
    | {
        ok: true;
        strategy: "time" | "band";
        rounds: number;
        everySeconds: number;
        perRound: number;
        lastRound: number;
        minUsd: number | null;
        maxUsd: number | null;
      }
    | { ok: false; error: string }
  >;
}

export function riskOnStack(input: { side: "buy" | "sell"; usd: number; cap: number; series: number[] }) {
  return pyJson("senda_risk", JSON.stringify(input)) as Promise<
    { ok: true; blocked: string | null; usd: number; drawdown: number } | { ok: false; error: string }
  >;
}
