import assert from "node:assert/strict";
import test from "node:test";
import { agentChains } from "./agent-chains.ts";

const SEND = ["solana", "ethereum", "base", "arbitrum", "optimism", "polygon", "avalanche", "bnb"];

test("an agent can name Solana and at least thirteen EVM chains", () => {
  const book = agentChains();
  assert.equal(book.schema, "senda.agent-chains.v1");
  assert.equal(book.solana, 1);
  assert.ok(book.evm >= 13);
  assert.deepEqual(book.signHere, SEND);
  assert.ok(book.rows.filter((row) => !row.sign).every((row) => row.note.includes("does not send")));
});
