import assert from "node:assert/strict";
import test from "node:test";
import { humanToRaw } from "./jup-cli.ts";
import { dcaPlan } from "./dca-plan.ts";

test("a CLI amount becomes raw units", () => {
  assert.equal(humanToRaw("1", 6), "1000000");
  assert.equal(humanToRaw("0.013987879", 9), "13987879");
});

test("a time DCA splits a store price into rounds of at least $10", () => {
  const plan = dcaPlan({ usd: 40, rounds: 4, everyDays: 7, strategy: "time" });
  assert.equal(plan.perRound, 10);
  assert.equal(plan.lastRound, 10);
  assert.equal(plan.everySeconds, 7 * 86400);
});

test("a round under $10 is not a Jupiter DCA", () => {
  assert.throws(() => dcaPlan({ usd: 25, rounds: 4, everyDays: 1, strategy: "time" }), /at least \$10/);
});
