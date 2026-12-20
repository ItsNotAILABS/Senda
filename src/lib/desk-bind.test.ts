import assert from "node:assert/strict";
import test from "node:test";
import { bindDesk, scopedKey, slotKind } from "./desk-bind.ts";

const A = "A".repeat(32).replace(/A/g, "1");
const B = "B".repeat(32).replace(/B/g, "2");

test("a private desk key is not written before a wallet is bound", () => {
  bindDesk("");
  assert.equal(scopedKey("senda.paper.fills.v1"), null);
  assert.equal(scopedKey("senda.wallet.v2"), null);
  assert.equal(slotKind("senda.paper.fills.v1"), "closed");
  assert.equal(scopedKey("senda.lang"), "senda.lang");
  assert.equal(slotKind("senda.lang"), "plain");
});

test("two wallets do not share a slot, and a foreign slot is not legacy", () => {
  bindDesk(A);
  assert.equal(scopedKey("senda.paper.fills.v1"), `senda.paper.fills.v1.${A}`);
  assert.equal(slotKind(`senda.paper.fills.v1.${A}`), "mine");
  assert.equal(slotKind(`senda.paper.fills.v1.${B}`), "other");
  assert.equal(slotKind("senda.paper.fills.v1"), "legacy");
  bindDesk("");
});
