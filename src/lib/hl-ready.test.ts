import assert from "node:assert/strict";
import test from "node:test";
import { hlReady } from "./hl-ready.ts";

test("an empty Hyperliquid account does not sign", () => {
  assert.equal(hlReady(0, 0, 10), "empty");
});

test("spot cash is a move, not a sign from the long button", () => {
  assert.equal(hlReady(0, 25, 10), "move");
});

test("a funded perp account can sign", () => {
  assert.equal(hlReady(20, 0, 10), "ready");
});
