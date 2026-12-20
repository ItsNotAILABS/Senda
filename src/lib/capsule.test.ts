import assert from "node:assert/strict";
import test from "node:test";
import { keepRoute, sealCapsule, SETTLE_PROGRAM, TOKEN_2022, TOKEN_PROGRAM } from "./capsule.ts";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

test("a capsule is the mint, and only a work carries the settle program", () => {
  assert.equal(sealCapsule({ mint: "not-a-mint" }), null);
  const coin = sealCapsule({ mint: USDC, token2022: false, quoteMs: 180.4 });
  assert.equal(coin?.tokenProgram, TOKEN_PROGRAM);
  assert.equal(coin?.settle, null);
  assert.equal(coin?.quoteMs, 180);
  assert.equal(coin?.solscan, `https://solscan.io/token/${USDC}`);
  const work = sealCapsule({ mint: USDC, token2022: true, work: true });
  assert.equal(work?.tokenProgram, TOKEN_2022);
  assert.equal(work?.settle, SETTLE_PROGRAM);
});

test("two quotes keep the faster one that still clears the gate", () => {
  const kept = keepRoute([
    { out: 100, impact: 0.2, ms: 900 },
    { out: 99, impact: 0.2, ms: 40 },
  ]);
  assert.equal(kept?.ms, 40);
  assert.equal(keepRoute([]), null);
});
