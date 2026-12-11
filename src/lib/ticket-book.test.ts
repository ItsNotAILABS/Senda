import assert from "node:assert/strict";
import test from "node:test";
import { acceptPay, claimableCents } from "./ticket-book.ts";

test("an off-chain pay reduces what a chain cash-out can still take", () => {
  const first = acceptPay(2_000, [], { ticket: "T", receiver: "S", cents: 1500, at: 1, settled: false });
  if ("error" in first) throw new Error(first.error);
  assert.equal(claimableCents(2_000, first.pays), 500);
  const again = acceptPay(2_000, first.pays, { ticket: "T", receiver: "S", cents: 600, at: 2, settled: false });
  assert.equal("error" in again, true);
  const replay = acceptPay(2_000, first.pays, { ticket: "T", receiver: "S", cents: 1500, at: 1, settled: false });
  assert.match("error" in replay ? replay.error : "", /already recorded/);
});
