import assert from "node:assert/strict";
import test from "node:test";
import { jupQuote, parseJupQuote } from "./jup-cli.ts";

/** Captured from: jup --format json spot quote --from So11111111111111111111111111111111111111112 --to EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v --raw-amount 1000000 */
const FIXTURE = `{
  "inputToken": {
    "id": "So11111111111111111111111111111111111111112",
    "symbol": "SOL",
    "decimals": 9
  },
  "outputToken": {
    "id": "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "symbol": "USDC",
    "decimals": 6
  },
  "inAmount": "0.001",
  "outAmount": "0.071406",
  "inUsdValue": 0.07138993273970289,
  "outUsdValue": 0.0713777905281105,
  "priceImpact": -0.01700829672533977
}`;

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

test("parseJupQuote reads the CLI json shape", () => {
  assert.deepEqual(parseJupQuote(FIXTURE), {
    outAmount: "0.071406",
    inAmount: "0.001",
    priceImpactPct: "-0.01700829672533977",
  });
});

test("parseJupQuote keeps a zero priceImpact", () => {
  const quote = parseJupQuote('{"inAmount":"1","outAmount":"2","priceImpact":0}');
  assert.equal(quote.priceImpactPct, "0");
});

test("parseJupQuote rejects a CLI error payload", () => {
  assert.throws(
    () => parseJupQuote('{"error":"Token not found: 11111111111111111111111111111111"}'),
    /Token not found/,
  );
});

test("parseJupQuote rejects missing priceImpact and non-json", () => {
  assert.throws(() => parseJupQuote('{"inAmount":"1","outAmount":"2"}'), /omitted priceImpact/);
  assert.throws(() => parseJupQuote("not json"), /not JSON/);
});

test("jupQuote rejects amounts and mints before spawning", () => {
  const badAmounts = ["0", "01", "1.5", "-1", "1e6", "", " 1", "+2"];
  for (const amount of badAmounts) {
    assert.throws(() => jupQuote({ inputMint: SOL, outputMint: USDC, amount }), /positive integer/);
  }
  const badMints = ["SOL", "USDC", "0".repeat(32), "O".repeat(32), SOL.slice(0, 31), `${SOL}11`];
  for (const inputMint of badMints) {
    assert.throws(() => jupQuote({ inputMint, outputMint: USDC, amount: "1000000" }), /base58/);
  }
  assert.throws(
    () => jupQuote({ inputMint: SOL, outputMint: "not-a-mint", amount: "1000000" }),
    /base58/,
  );
});
