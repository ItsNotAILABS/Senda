import assert from "node:assert/strict";
import test from "node:test";
import { corr, liqDistance, rsi, scanRank, sizeFromRisk, sma, tapeSentiment, var95 } from "./desk-math.ts";

test("scanner ranks the biggest move first", () => {
  const rows = scanRank([
    { symbol: "A", price: 1, change: 1 },
    { symbol: "B", price: 1, change: -8 },
    { symbol: "C", price: 0, change: 40 },
  ]);
  assert.equal(rows[0].symbol, "B");
  assert.equal(rows.some((row) => row.symbol === "C"), false);
});

test("sentiment is the share that is up", () => {
  const mood = tapeSentiment([
    { symbol: "A", price: 1, change: 2 },
    { symbol: "B", price: 1, change: -1 },
    { symbol: "C", price: 1, change: 0 },
  ]);
  assert.equal(mood.up, 1);
  assert.equal(mood.score, 33);
});

test("sma and rsi need enough closes", () => {
  assert.equal(sma([1, 2, 3], 2), 2.5);
  assert.equal(sma([1], 2), null);
  const up = Array.from({ length: 20 }, (_, i) => i + 1);
  const got = rsi(up, 14);
  assert.ok(got != null && got > 50);
});

test("correlation of the same series is one", () => {
  const a = [0.01, -0.02, 0.03, 0.01, -0.01, 0.02];
  const same = corr(a, a);
  assert.ok(same != null && Math.abs(same - 1) < 1e-9);
  assert.equal(corr([1], [1]), null);
});

test("size and var stay inside the numbers given", () => {
  const sized = sizeFromRisk(1000, 1, 5);
  assert.ok("usd" in sized && Math.abs(sized.usd - 200) < 1e-9);
  const risk = var95([100, 99, 98, 97, 96, 95, 94, 93, 92], 100);
  assert.ok(risk && risk.usd > 0);
  assert.equal(var95([1, 2], 100), null);
  assert.ok(Math.abs((liqDistance(100, 80) ?? 0) - 0.2) < 1e-9);
  assert.equal(liqDistance(0, 80), null);
});
