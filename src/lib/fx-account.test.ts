import assert from "node:assert/strict";
import test from "node:test";
import { FX_HELD, USDC, rawOf } from "./fx-account.ts";

test("the currency account is the mints that quoted, not a browser balance", () => {
  assert.deepEqual(
    FX_HELD.map((row) => row.code),
    ["MXN", "EUR", "GBP", "CHF"],
  );
  assert.equal(FX_HELD.find((row) => row.code === "MXN")?.issuer, "Real MXN");
  assert.equal(USDC.decimals, 6);
  assert.equal(rawOf(10, 6), 10_000_000);
  assert.equal(rawOf(10, 9), 10_000_000_000);
  assert.equal(rawOf(0, 6), 0);
});
