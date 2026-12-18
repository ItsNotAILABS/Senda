import assert from "node:assert/strict";
import test from "node:test";
import { planMove } from "./move-service.ts";

test("a person's wallet never goes to the CLI", () => {
  for (const order of ["send-sol", "send-usdc", "market", "limit", "stop", "twap"] as const) {
    const plan = planMove("user", order);
    assert.equal(plan.ok, true);
    if (plan.ok) assert.equal(plan.signer, "wallet");
  }
});

test("the house CLI signs sends and refuses the book", () => {
  const sol = planMove("house", "send-sol");
  const usdc = planMove("house", "send-usdc");
  assert.equal(sol.ok && sol.signer, "cli");
  assert.equal(usdc.ok && usdc.network, "devnet");
  assert.equal(planMove("house", "market").ok, false);
  assert.equal(planMove("house", "limit").ok, false);
  assert.equal(planMove("house", "twap").ok, false);
});

test("an agent market is not a second CLI path", () => {
  const plan = planMove("agent", "market");
  assert.equal(plan.ok && plan.signer, "agent");
  assert.equal(planMove("agent", "twap").ok, false);
});
