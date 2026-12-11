import assert from "node:assert/strict";
import test from "node:test";
import { nextAsk, planLegs } from "./seat-trade.ts";

test("one wallet is not a split", () => {
  assert.equal(planLegs(25, [{ address: "a".repeat(32), name: "Phantom" }]).ok, false);
});

test("a split gives each wallet at least a dollar and does not open the next account in the same app", () => {
  const plan = planLegs(25, [
    { address: "A".repeat(32), name: "Phantom 1", walletId: "phantom" },
    { address: "B".repeat(32), name: "Phantom 2", walletId: "phantom" },
    { address: "C".repeat(32), name: "Solflare", walletId: "solflare" },
  ]);
  assert.equal(plan.ok, true);
  if (!plan.ok) return;
  assert.equal(plan.legs.length, 3);
  assert.ok(plan.legs.every((leg) => leg.usd >= 1));
  assert.equal(nextAsk("A".repeat(32), plan.legs[0], ""), "sign");
  assert.equal(nextAsk("A".repeat(32), plan.legs[1], "phantom"), "switch");
  assert.equal(nextAsk("B".repeat(32), plan.legs[2], "phantom"), "open");
});

test("three wallets cannot split two dollars", () => {
  const plan = planLegs(2, [
    { address: "A".repeat(32), name: "Phantom" },
    { address: "B".repeat(32), name: "Solflare" },
    { address: "C".repeat(32), name: "Backpack" },
  ]);
  assert.equal(plan.ok, false);
});
