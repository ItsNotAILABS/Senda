import assert from "node:assert/strict";
import test from "node:test";
import { cardTail, cliCanMove, MOVE_TOKENS } from "./money-tail.ts";

test("a card load is Phantom, and the CLI key only moves devnet SOL", () => {
  assert.equal(cardTail("mpay").signer, "phantom");
  assert.equal(cardTail("solcard").signer, "phantom");
  assert.equal(cardTail("pintopay").signer, "none");
  assert.equal(cliCanMove("SOL", "devnet").ok, true);
  assert.equal(cliCanMove("USDC", "devnet").ok, true);
  assert.equal(cliCanMove("JUP", "devnet").ok, false);
  assert.equal(cliCanMove("SOL", "mainnet-beta").ok, false);
  assert.equal(MOVE_TOKENS.find((row) => row.symbol === "JUP")?.mint, "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN");
});
