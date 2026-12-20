import assert from "node:assert/strict";
import test from "node:test";
import { billSeats, seatBill, turnCents, turnUsd } from "./agent-cost.ts";

test("a desk turn is two cents and a floor turn is eight", () => {
  assert.equal(turnUsd("grok-4.5"), 0.02);
  assert.equal(turnCents("grok-4.7"), 8);
  assert.equal(turnUsd("nope"), 0.02);
});

test("a thousand users do not change what one user pays", () => {
  const one = seatBill(1);
  const many = seatBill(1000);
  assert.equal(one.perUser, 0.4);
  assert.equal(many.perUser, one.perUser);
  assert.equal(many.desk, 400);
  assert.equal(many.turns, 20_000);
});

test("the seat table is the one we publish", () => {
  const rows = billSeats();
  assert.deepEqual(rows.map((row) => row.users), [10, 20, 30, 40, 100, 1000]);
  assert.equal(rows[0].desk, 4);
  assert.equal(rows[3].desk, 16);
  assert.equal(rows[4].desk, 40);
});
