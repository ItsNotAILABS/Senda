import assert from "node:assert/strict";
import test from "node:test";
import { encodeBurnSolana, solanaMintRecipient } from "./cctp.ts";

test("a Solana recipient is 32 bytes inside the burn, and the burn is not an Ethereum address", () => {
  const recipient = solanaMintRecipient("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  assert.equal(recipient.length, 64);
  assert.notEqual(recipient.slice(0, 24), "0".repeat(24));
  const data = encodeBurnSolana(1_000_000n, recipient, "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48");
  assert.equal(data.slice(0, 10), "0x8e0250ee");
  assert.equal(data.length, 10 + 64 * 7);
});
