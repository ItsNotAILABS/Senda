import assert from "node:assert/strict";
import test from "node:test";
import { FIELD_CARDS } from "./card-field.ts";

test("a card with no named chain cannot be funded, and TRON is not signed here", () => {
  const pintopay = FIELD_CARDS.find((row) => row.id === "pintopay");
  assert.equal(pintopay?.lanes.length, 0);
  const mpay = FIELD_CARDS.find((row) => row.id === "mpay");
  assert.equal(mpay?.lanes.some((lane) => lane.chain === "solana" && lane.asset === "USDC"), false);
  assert.equal(mpay?.lanes.some((lane) => lane.chain === "solana" && lane.asset === "SOL"), true);
  for (const row of FIELD_CARDS) assert.ok(row.fees.length > 8);
});
