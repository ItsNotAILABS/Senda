import assert from "node:assert/strict";
import test from "node:test";
import { assertLeverageSigner, bindLeverageReview, leverageReviewError } from "../src/lib/leverage-review.ts";

const intent = { owner: "wallet-a", asset: "SOL", side: "long", collateral: 50, leverage: 5 };
const result = { tx: "wire", quote: { entry: 100, liq: 82, sizeUsd: 250, collateralUsd: 50, feeUsd: 0.15,
  leverage: 5.02, side: "long", liquidationDistancePct: 18, reviewWindowMs: 30000 } };

test("the request begins the review clock, not the HTTP response", () => {
  const r = bindLeverageReview(result, intent, 1000);
  assert.equal(r.expiresAt, 31000);
  assert.equal(leverageReviewError(r, intent, 50, 30999), null);
  assert.match(leverageReviewError(r, intent, 50, 31000), /expired/);
});
test("fails closed on missing or oversized expiry", () => {
  for (const reviewWindowMs of [0, NaN, 30001]) {
    assert.throws(() => bindLeverageReview({ ...result, quote: { ...result.quote, reviewWindowMs } }, intent, 1000), /review window/);
  }
});
test("each intent input, active wallet and re-read spend cap must match", () => {
  const r = bindLeverageReview(result, intent, 1000);
  for (const [k,v] of Object.entries({ owner: "wallet-b", collateral: 51, asset: "BTC", side: "short", leverage: 10 })) {
    assert.match(leverageReviewError(r, { ...intent, [k]: v }, 100, 2000), /changed/);
  }
  assert.match(leverageReviewError(r, intent, 49, 2000), /spend cap/);
});
test("an unreviewed signer or changed active wallet cannot sign", () => {
  assert.doesNotThrow(() => assertLeverageSigner("wallet-a", ["keeper", "wallet-a"], "wallet-a"));
  assert.throws(() => assertLeverageSigner("wallet-a", ["keeper"], "wallet-a"), /does not match/);
  assert.throws(() => assertLeverageSigner("wallet-a", ["wallet-a"], "wallet-b"), /does not match/);
});
