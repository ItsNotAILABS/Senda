import assert from "node:assert/strict";
import test from "node:test";
import { makeTake, pocketAsk, pocketName, sampleTradable, MAKE_CUT, PULLBACK_MIN_TRADES } from "./desk-protocol.ts";

test("a pocket needs a real name", () => {
  assert.equal(pocketName("").ok, false);
  assert.equal(pocketName("r").ok, false);
  const rent = pocketName("  rent  ");
  assert.equal(rent.ok && rent.name, "rent");
});

test("open a pocket called rent is the ask", () => {
  assert.deepEqual(pocketAsk("open a pocket called rent"), { name: "rent" });
  assert.deepEqual(pocketAsk("make a pocket named groceries"), { name: "groceries" });
  assert.equal(pocketAsk("what is a pocket"), null);
  assert.equal(pocketAsk("open the book"), null);
});

test("a thin sample is not a trade", () => {
  assert.equal(sampleTradable(PULLBACK_MIN_TRADES - 1, 1), false);
  assert.equal(sampleTradable(PULLBACK_MIN_TRADES, 0), false);
  assert.equal(sampleTradable(PULLBACK_MIN_TRADES, 0.2), true);
});

test("make pays the price and takes nothing", () => {
  assert.equal(MAKE_CUT, 0);
  const row = makeTake(25);
  assert.deepEqual(row, { pay: 25, cut: 0 });
  assert.equal("error" in makeTake(0), true);
});
