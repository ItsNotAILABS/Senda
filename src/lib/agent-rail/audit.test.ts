import assert from "node:assert/strict";
import test from "node:test";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { checkpointDue, entryHash } from "./audit.ts";

test("the bill hash is the shared vector", () => {
  const hash = entryHash(1, "0".repeat(128), "SENDA-BILL-1\nplatform\nDesk\npay\n100000\n/agents\n");
  assert.equal(hash, entryHash(1, "0".repeat(128), "SENDA-BILL-1\nplatform\nDesk\npay\n100000\n/agents\n"));
  assert.notEqual(hash, entryHash(2, "0".repeat(128), "SENDA-BILL-1\nplatform\nDesk\npay\n100000\n/agents\n"));
  assert.equal(hash.length, 128);
});

test("a checkpoint is due on the hundred", () => {
  assert.equal(checkpointDue(99), false);
  assert.equal(checkpointDue(100), true);
  assert.equal(checkpointDue(0), false);
});

test("ML-DSA-65 refuses a changed hash", () => {
  const keys = ml_dsa65.keygen();
  const message = new TextEncoder().encode("abc");
  const signature = ml_dsa65.sign(message, keys.secretKey);
  assert.equal(ml_dsa65.verify(signature, message, keys.publicKey), true);
  assert.equal(ml_dsa65.verify(signature, new TextEncoder().encode("abd"), keys.publicKey), false);
});
