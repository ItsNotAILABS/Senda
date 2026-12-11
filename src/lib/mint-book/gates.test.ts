import assert from "node:assert/strict";
import test from "node:test";
import { buyAdmits, priceAdmits, saneMeta, saneMint, sourceNames } from "./gates.ts";

test("a mint from two lists keeps both names", () => {
  assert.deepEqual(sourceNames(1 | 16), ["jupiter", "orca"]);
});

test("metadata refuses an empty symbol and a decimal past 18", () => {
  assert.equal(saneMeta({ symbol: "SOL", name: "Solana", decimals: 9 }), true);
  assert.equal(saneMeta({ symbol: " ", name: "Solana", decimals: 9 }), false);
  assert.equal(saneMeta({ symbol: "SOL", name: "", decimals: 9 }), false);
  assert.equal(saneMeta({ symbol: "SOL", name: "Solana", decimals: 19 }), false);
  assert.equal(saneMeta({ symbol: "SOL", name: "Solana", decimals: null }), false);
});

test("a mint has to be base58", () => {
  assert.equal(saneMint("So11111111111111111111111111111111111111112"), true);
  assert.equal(saneMint("not-a-mint"), false);
});

test("a live price is required, and a zero price is not", () => {
  assert.equal(priceAdmits(0.01), true);
  assert.equal(priceAdmits(0), false);
});

test("only a buy with output and impact at or under 10 percent is admitted", () => {
  assert.equal(buyAdmits("1000", 0.04), true);
  assert.equal(buyAdmits("1000", 12), false);
  assert.equal(buyAdmits("0", 0.01), false);
  assert.equal(buyAdmits("", 0.01), false);
});
