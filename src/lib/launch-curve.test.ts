import assert from "node:assert/strict";
import test from "node:test";
import { openingPrice, priceMultiple } from "./launch-curve.ts";

test("opening price is valuation over supply", () => {
  assert.equal(openingPrice(100_000_000, 5_000), 0.00005);
});

test("classic is 4x at half sold, balanced is 1.778x", () => {
  assert.ok(Math.abs(priceMultiple("classic", 0.5) - 4) < 1e-9);
  assert.ok(Math.abs(priceMultiple("balanced", 0.5) - 16 / 9) < 1e-9);
});

test("gentle is under 2x at half sold", () => {
  const n = priceMultiple("gentle", 0.5);
  assert.ok(n > 1 && n < 2);
});
