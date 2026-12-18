import assert from "node:assert/strict";
import test from "node:test";
import { usdcValue } from "./usdc-minor.ts";

test("one USDC is one million minor units", () => {
  assert.equal(usdcValue(1), 1_000_000);
  assert.equal(usdcValue(20.5), 20_500_000);
  assert.throws(() => usdcValue(0.5), /\$1/);
});
