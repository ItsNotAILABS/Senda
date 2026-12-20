import assert from "node:assert/strict";
import test from "node:test";
import { chainName, pickupCode } from "./green-dot.ts";

test("an empty Green Dot body is not a pickup code", () => {
  assert.equal(pickupCode(null), "");
  assert.equal(pickupCode({}), "");
  assert.equal(pickupCode({ status: "ok" }), "");
  assert.equal(pickupCode({ claimCode: "GD-4419" }), "GD-4419");
});

test("only the cash chains Green Dot names are stores", () => {
  assert.equal(chainName("Walmart Supercenter"), "Walmart");
  assert.equal(chainName("CVS Pharmacy"), "CVS");
  assert.equal(chainName("Target"), null);
});
