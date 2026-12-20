import assert from "node:assert/strict";
import test from "node:test";
import { bring, sendCap } from "./brought-rail.ts";

const ADDR = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

test("a brought card keeps the last four and refuses a full number", () => {
  const card = bring({ kind: "card", name: "My Jupiter", network: "Visa", last4: "2330", asset: "USDC", address: ADDR });
  if ("error" in card) throw new Error(card.error);
  assert.equal(card.last4, "2330");
  const pan = bring({ kind: "card", name: "My Jupiter", network: "Visa", last4: "4242424242422330", asset: "USDC", address: ADDR });
  assert.match("error" in pan ? pan.error : "", /full card number/);
  assert.equal(sendCap("SOL", 21), "SOL sends stop at 20.");
});
