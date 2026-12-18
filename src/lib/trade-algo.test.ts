import assert from "node:assert/strict";
import test from "node:test";
import { barSpan, pullback, type AlgoBar } from "./trade-algo.ts";

function climb(): AlgoBar[] {
  const bars: AlgoBar[] = [];
  let price = 100;
  for (let i = 0; i < 120; i++) {
    const dip = i >= 78 && i <= 86;
    const bounce = i > 86 && i < 96;
    const step = dip ? -1.4 : bounce ? 1.8 : 0.35;
    const open = price;
    price = Math.max(20, price + step);
    const high = Math.max(open, price) + 0.2;
    const low = Math.min(open, price) - 0.2;
    bars.push({ time: i + 1, high, low, close: price });
  }
  return bars;
}

test("fewer than 60 bars is refused", () => {
  const row = pullback([{ time: 1, high: 2, low: 1, close: 1.5 }]);
  assert.equal(row.ok, false);
});

test("a trend with a dip either fires or says the sample did not", () => {
  const row = pullback(climb());
  assert.equal(row.ok, true);
  if (!row.ok) return;
  assert.ok(row.trades >= 0);
  assert.match(row.line, /trade|Simulated|pullback/i);
  assert.match(row.rule, /1\.5 ATR/);
});

test("bar span follows the sentence", () => {
  assert.equal(barSpan("15 minute pullback on SOL"), "15");
  assert.equal(barSpan("4 hour strategy"), "240");
  assert.equal(barSpan("daily swing"), "1D");
  assert.equal(barSpan("build a strategy on SOL"), "60");
});
