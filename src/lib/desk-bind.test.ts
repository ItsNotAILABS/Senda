import assert from "node:assert/strict";
import test from "node:test";
import { bindDesk, scopedKey, slotKind } from "./desk-bind.ts";

const A = "A".repeat(32).replace(/A/g, "1");
const B = "B".repeat(32).replace(/B/g, "2");

test("the desk still saves on this phone before a wallet is bound", () => {
  bindDesk("");
  assert.equal(scopedKey("senda.paper.fills.v1"), "senda.paper.fills.v1");
  assert.equal(scopedKey("senda.tape.watch"), "senda.tape.watch");
  assert.equal(slotKind("senda.paper.fills.v1"), "plain");
  assert.equal(scopedKey("senda.lang"), "senda.lang");
});

test("two wallets do not share a slot, and a foreign slot is not legacy", () => {
  bindDesk(A);
  assert.equal(scopedKey("senda.paper.fills.v1"), `senda.paper.fills.v1.${A}`);
  assert.equal(slotKind(`senda.paper.fills.v1.${A}`), "mine");
  assert.equal(slotKind(`senda.paper.fills.v1.${B}`), "other");
  assert.equal(slotKind("senda.paper.fills.v1"), "legacy");
  bindDesk("");
});
