import assert from "node:assert/strict";
import test from "node:test";
import { bridgeMove } from "./bridge-mechanics.ts";

test("Circle is two signatures, and BNB is not a burn", () => {
  const base = bridgeMove("solana", "Base");
  assert.equal(base.mechanic, "cctp");
  assert.equal(base.signatures, 2);
  assert.equal(bridgeMove("solana", "ethereum").mechanic, "cctp");
  assert.equal(bridgeMove("Base", "Base").mechanic, "same-chain");
  assert.equal(bridgeMove("solana", "bnb").mechanic, "refused");
  assert.match(bridgeMove("solana", "bnb").line, /does not mint on BNB/);
  assert.equal(bridgeMove("solana", "arbitrum").mechanic, "export");
  const inbound = bridgeMove("ethereum", "solana");
  assert.equal(inbound.mechanic, "cctp");
  assert.equal(inbound.signatures, 2);
  assert.match(inbound.line, /will not send the burn/);
  assert.equal(bridgeMove("base", "solana").mechanic, "cctp");
  assert.equal(bridgeMove("solana", "optimism").mechanic, "solver");
  assert.equal(bridgeMove("solana", "tron").mechanic, "refused");
});
