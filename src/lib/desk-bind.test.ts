import assert from "node:assert/strict";
import test from "node:test";
import { bindDesk, claimFor, scopedKey, slotKind } from "./desk-bind.ts";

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

test("a guest list stays put until the first account takes it", () => {
  const bag = new Map<string, string>();
  bag.set("senda.tape.watch", "[\"SOL\"]");
  const store = {
    get: (key: string) => bag.get(key) ?? null,
    set: (key: string, value: string) => { bag.set(key, value); },
    remove: (key: string) => { bag.delete(key); },
  };
  const first = "1".repeat(32);
  const second = "2".repeat(32);
  assert.equal(claimFor(first, "senda.tape.watch", store), "[\"SOL\"]");
  assert.equal(bag.get("senda.tape.watch"), undefined);
  assert.equal(bag.get(`senda.tape.watch.${first}`), "[\"SOL\"]");
  assert.equal(claimFor(second, "senda.tape.watch", store), null);
  assert.equal(bag.get(`senda.tape.watch.${second}`), undefined);
  bindDesk("");
});
