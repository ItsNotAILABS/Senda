import assert from "node:assert/strict";
import test from "node:test";
import { algoSize, rankBook, type BookRow } from "./book-strategies.ts";

const MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function row(partial: Partial<BookRow> & Pick<BookRow, "symbol" | "premium">): BookRow {
  return {
    mint: MINT,
    last: 10,
    liquidity: 100_000,
    change24h: 0,
    ...partial,
  };
}

test("a 2% discount in a real pool is a buy", () => {
  const [pick] = rankBook([row({ symbol: "SOL", premium: -0.03 })], 100);
  assert.equal(pick?.side, "buy");
  assert.ok(pick && pick.usd >= 1 && pick.usd <= 100);
});

test("inside the noise, or under 2%, nothing ranks", () => {
  assert.equal(rankBook([row({ symbol: "SOL", premium: -0.004 })], 100).length, 0);
  assert.equal(rankBook([row({ symbol: "SOL", premium: -0.015 })], 100).length, 0);
});

test("a mark 20% off is treated as broken, not as an edge", () => {
  assert.equal(rankBook([row({ symbol: "SOL", premium: -0.2, liquidity: 5_000_000 })], 100).length, 0);
});

test("a thin pool loses to a smaller gap in a deep pool", () => {
  const ranked = rankBook(
    [
      row({ symbol: "THIN", premium: -0.08, liquidity: 3_000 }),
      row({ symbol: "DEEP", premium: -0.03, liquidity: 2_000_000 }),
    ],
    500,
  );
  assert.equal(ranked[0]?.symbol, "DEEP");
});

test("a discount on a name already down 8% ranks under a calm one", () => {
  const ranked = rankBook(
    [
      row({ symbol: "KNIFE", premium: -0.05, liquidity: 200_000, change24h: -0.12 }),
      row({ symbol: "CALM", premium: -0.04, liquidity: 200_000, change24h: -0.01 }),
    ],
    100,
  );
  assert.equal(ranked[0]?.symbol, "CALM");
});

test("a pool under $2,000 is not a signal", () => {
  assert.equal(rankBook([row({ symbol: "DUST", premium: -0.06, liquidity: 800 })], 100).length, 0);
});

test("size stays inside the cap and grows with the gap, not past 0.8% of the pool", () => {
  const tight = algoSize(100_000, -0.02, 500);
  const wide = algoSize(100_000, -0.08, 500);
  assert.equal(tight, 400);
  assert.equal(wide, 500);
  assert.equal(algoSize(100_000, -0.08, 2_000), 800);
});

test("a rich name and a cheap name both come back, best score first on each side", () => {
  const ranked = rankBook(
    [
      row({ symbol: "CHEAP", premium: -0.04, liquidity: 80_000 }),
      row({ symbol: "RICH", premium: 0.05, liquidity: 90_000 }),
    ],
    100,
  );
  assert.deepEqual(ranked.map((row) => row.side), ["buy", "sell"]);
});
