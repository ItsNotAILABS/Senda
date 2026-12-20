import assert from "node:assert/strict";
import test from "node:test";
import { canContinue, ruleFor, type TwapContract } from "./order-contract.ts";

const row: TwapContract = {
  id: "sig",
  kind: "twap",
  owner: "owner",
  mint: "mint",
  symbol: "SOL",
  side: "buy",
  sliceUsd: 5,
  left: 2,
  everyMs: 60_000,
  nextAt: 1_000,
  openedBy: "sig",
};

test("the first signature is the wallet, and a twap does not ask again", () => {
  assert.equal(ruleFor("market").signer, "wallet");
  assert.equal(ruleFor("limit").signer, "wallet");
  assert.equal(ruleFor("twap").signer, "wallet");
  assert.equal(canContinue(row, 1_000), false);
  assert.equal(canContinue(row, 99_000), false);
});
