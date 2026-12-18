import assert from "node:assert/strict";
import test from "node:test";
import { settle, spend } from "./engine.ts";

test("unconfirmed money does not open usage", () => {
  const row = settle({ door: "grok-usdc", cents: 500, confirmed: false, seen: false });
  assert.equal(row.ok, false);
  if (!row.ok) assert.equal(row.reason, "not confirmed");
});

test("a card and a USDC payment open the same cents and do not replay", () => {
  const usdc = settle({ door: "grok-usdc", cents: 1000, confirmed: true, seen: false });
  const card = settle({ door: "grok-card", cents: 1000, confirmed: true, seen: false });
  assert.equal(usdc.ok && usdc.applied && usdc.destination, "Senda wallet");
  assert.equal(card.ok && card.applied && card.opensCents, 1000);
  const again = settle({ door: "grok-card", cents: 1000, confirmed: true, seen: true });
  assert.equal(again.ok && !again.applied, true);
});

test("a fund card stays in Stripe and does not open Grok", () => {
  const row = settle({ door: "fund-card", cents: 2500, confirmed: true, seen: false });
  assert.equal(row.ok && row.applied && row.opens, "stripe-only");
});

test("spending usage does not move the cash", () => {
  const short = spend(100, 250);
  assert.equal(short.ok, false);
  const used = spend(1000, 250);
  assert.deepEqual(used, { ok: true, leftCents: 750, cashMoved: false });
});
