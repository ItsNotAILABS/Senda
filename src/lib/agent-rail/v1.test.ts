import assert from "node:assert/strict";
import test from "node:test";
import { entryHash } from "./audit.ts";
import { GENESIS, atomsFromUsd, readBill, verifyChain, writeBill, b58decode } from "./v1.ts";

const MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const VECTOR = "ec82887b416463d9fbca755ebf5dc90a8b97cb6fee8cd9ed08fa1f90baa5442b5ed732824c2c13007298b3b4f4d69de746a45e81d8d44b7ed634d0ca4ecd1a69";

test("a dollar is one million atoms and the mint is 32 bytes", () => {
  assert.equal(atomsFromUsd("1.00"), "1000000");
  assert.equal(atomsFromUsd("0.10"), "100000");
  assert.equal(atomsFromUsd("100"), "100000000");
  assert.deepEqual(atomsFromUsd("100.01"), { error: "An exact bill is $0.01 to $100." });
  assert.equal(b58decode(MINT)?.length, 32);
});

test("the official bill hashes with the other languages", () => {
  const written = writeBill({ kind: "platform", agent: "Desk", payTo: MINT, amount: "1000000", resource: "/agents", transaction: "" });
  assert.equal(written.ok, true);
  if (!written.ok) return;
  assert.equal(entryHash(1, GENESIS, written.body), VECTOR);
  const read = readBill(written.body);
  assert.equal("amount" in read && read.amount, "1000000");
  assert.equal(writeBill({ kind: "platform", agent: "Desk", payTo: "pay", amount: "1000000", resource: "/agents", transaction: "" }).ok, false);
});

test("a broken link is refused", () => {
  const first = writeBill({ kind: "platform", agent: "Desk", payTo: MINT, amount: "1000000", resource: "/agents", transaction: "" });
  const second = writeBill({ kind: "third-party", agent: "Outside", payTo: MINT, amount: "100000", resource: "/agents", transaction: "" });
  if (!first.ok || !second.ok) throw new Error("bill");
  const one = { n: 1, prev: GENESIS, body: first.body, hash: entryHash(1, GENESIS, first.body) };
  const two = { n: 2, prev: one.hash, body: second.body, hash: entryHash(2, one.hash, second.body) };
  assert.deepEqual(verifyChain([one, two], entryHash), { ok: true });
  assert.equal(verifyChain([{ ...two, prev: "1".repeat(128) }], entryHash).ok, false);
});
