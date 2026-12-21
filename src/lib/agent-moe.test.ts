import assert from "node:assert/strict";
import test from "node:test";
import { pickExperts, seatTrade } from "./agent-moe.mjs";

test("a trade seats Genesis and Utility and does not sign", () => {
  const row = seatTrade({ symbol: "SOL", mint: "So11111111111111111111111111111111111111112", task: "trade" });
  assert.deepEqual(row.experts, ["genesis", "utility"]);
  assert.equal(row.sign, false);
  assert.equal(row.orderSubmitted, false);
  assert.equal(row.genesis?.character, "sen");
  assert.match(row.line, /Neither expert signs/);
});

test("a transfer seats Utility only", () => {
  assert.deepEqual(pickExperts("transfer"), ["utility"]);
  const row = seatTrade({ task: "transfer" });
  assert.equal(row.genesis, null);
  assert.equal(row.utility.task, "transfer");
  assert.equal(row.sign, false);
});
