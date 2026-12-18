import assert from "node:assert/strict";
import test from "node:test";
import { fraction, liveCards, poolCards, postedCard, usd } from "./agent-cards.ts";

test("a percent and a fraction both become a fraction the card can paint", () => {
  assert.equal(fraction(2.5), 0.025);
  assert.equal(fraction(0.025), 0.025);
  assert.equal(fraction(900), null);
  assert.equal(fraction(Number.NaN), null);
});

test("pool cards say a signature is still required and do not invent a transaction", () => {
  const cards = poolCards(
    { mint: "mint", symbol: "bonk", dayChange: 4, pools: [{ id: "abc", dex: "Raydium", type: "CLMM", liquidity: 2_500_000, quote: "USDC" }] },
    new Set(),
  );
  assert.equal(cards.length, 1);
  assert.equal(cards[0].signs, true);
  assert.equal(cards[0].kind, "pool");
  assert.equal(cards[0].value, usd(2_500_000));
  assert.equal("unsigned" in cards[0], false);
  assert.match(cards[0].sign, /signature/);
});

test("a post is a card, and a paragraph is refused", () => {
  const bad = postedCard({ title: "hello" }, new Set());
  assert.equal(bad.ok, false);
  const good = postedCard({ title: "SOL", value: "$142", by: "Muse", points: [1, 2, "no", 3] }, new Set());
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.card.kind, "post");
    assert.equal(good.card.signs, false);
    assert.deepEqual(good.card.points, [1, 2, 3]);
    assert.equal(good.card.by, "Muse");
  }
});

test("the live tray keeps the star on the symbol", () => {
  const cards = liveCards([{ symbol: "sol", price: 140, change: -1.2 }], new Set(["live:SOL"]));
  assert.equal(cards[0].starred, true);
  assert.equal(cards[0].signs, false);
  assert.equal(cards[0].change, -0.012);
});
