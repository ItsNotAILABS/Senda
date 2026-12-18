import assert from "node:assert/strict";
import test from "node:test";
import { gateSpend } from "./spend-cap.ts";

const cap = 100;

test("1. five dollars of USDC under a 100 cap passes", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 5, usd: 5, cap });
  assert.equal(row.ok, true);
  assert.equal(row.ok && row.usd, 5);
});

test("2. one dollar of USDC is the smallest sign and passes", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 1, usd: 1, cap });
  assert.equal(row.ok, true);
});

test("3. fifty cents of USDC is refused", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 0.5, usd: 0.5, cap });
  assert.equal(row.ok, false);
  assert.match(row.ok ? "" : row.line, /smallest/);
});

test("4. a zero USDC send is refused", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 0, usd: 0, cap });
  assert.equal(row.ok, false);
});

test("5. one hundred dollars on a 100 cap passes", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 100, usd: 100, cap });
  assert.equal(row.ok, true);
});

test("6. one cent over the cap is refused", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 100.01, usd: 100.01, cap });
  assert.equal(row.ok, false);
  assert.match(row.ok ? "" : row.line, /over the \$100 cap/);
});

test("7. the top of the rail, 5000 dollars, passes", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 5000, usd: 5000, cap: 5000 });
  assert.equal(row.ok, true);
});

test("8. one dollar past 5000 is refused", () => {
  const row = gateSpend({ kind: "usdc", symbol: "USDC", amount: 5001, usd: 5001, cap: 5000 });
  assert.equal(row.ok, false);
});

test("9. a 25 dollar trade under the cap passes", () => {
  const row = gateSpend({ kind: "trade", symbol: "SOL", amount: 25, usd: 25, cap });
  assert.equal(row.ok, true);
});

test("10. a trade with no size is refused", () => {
  const row = gateSpend({ kind: "trade", symbol: "JUP", amount: 0, usd: 0, cap });
  assert.equal(row.ok, false);
});

test("11. a trade over the cap is refused and not cut down", () => {
  const row = gateSpend({ kind: "trade", symbol: "BONK", amount: 250, usd: 250, cap });
  assert.equal(row.ok, false);
  assert.match(row.ok ? "" : row.line, /Nothing moves/);
});

test("12. half a SOL at 150 dollars is 75 and passes a 100 cap", () => {
  const row = gateSpend({ kind: "sol", symbol: "SOL", amount: 0.5, usd: 75, cap });
  assert.equal(row.ok, true);
  assert.equal(row.ok && row.usd, 75);
});

test("13. one SOL at 150 dollars is over a 100 cap", () => {
  const row = gateSpend({ kind: "sol", symbol: "SOL", amount: 1, usd: 150, cap });
  assert.equal(row.ok, false);
});

test("14. SOL with no dollar mark is refused", () => {
  const row = gateSpend({ kind: "sol", symbol: "SOL", amount: 0.2, usd: 0, cap });
  assert.equal(row.ok, false);
  assert.match(row.ok ? "" : row.line, /no dollar mark/);
});

test("15. a zero SOL send is refused before the mark matters", () => {
  const row = gateSpend({ kind: "sol", symbol: "SOL", amount: 0, usd: 30, cap });
  assert.equal(row.ok, false);
  assert.match(row.ok ? "" : row.line, /No amount/);
});

test("16. BONK under the cap passes when it has a mark", () => {
  const row = gateSpend({ kind: "spl", symbol: "BONK", amount: 1000, usd: 20, cap });
  assert.equal(row.ok, true);
});

test("17. BONK over the cap is refused", () => {
  const row = gateSpend({ kind: "spl", symbol: "BONK", amount: 9000, usd: 180, cap });
  assert.equal(row.ok, false);
});

test("18. a held token with no mark does not skip the cap", () => {
  const row = gateSpend({ kind: "spl", symbol: "BONK", amount: 50, usd: 0, cap });
  assert.equal(row.ok, false);
  assert.match(row.ok ? "" : row.line, /cannot pass/);
});

test("19. a broken cap falls back to 100 and does not open the pipe", () => {
  const big = gateSpend({ kind: "usdc", symbol: "USDC", amount: 4000, usd: 4000, cap: Number.NaN });
  assert.equal(big.ok, false);
  const small = gateSpend({ kind: "usdc", symbol: "USDC", amount: 40, usd: 40, cap: Number.NaN });
  assert.equal(small.ok && small.cap, 100);
});

test("20. a coin under one dollar still passes when the mark is under the cap", () => {
  const row = gateSpend({ kind: "sol", symbol: "SOL", amount: 0.001, usd: 0.15, cap });
  assert.equal(row.ok, true);
  assert.equal(row.ok && row.usd, 0.15);
});
