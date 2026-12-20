import assert from "node:assert/strict";
import test from "node:test";
import { screenTape, pageTape } from "./radar-screen.ts";

test("the screener counts a day move once", () => {
  const board = screenTape([
    { id: "a", symbol: "UP", name: "Up", price: 2, change: 12, volume: 1_000_000, liquidity: 10 },
    { id: "b", symbol: "DN", name: "Down", price: 1, change: -30, volume: 0, liquidity: 50 },
    { id: "c", symbol: "FLAT", name: "Flat", price: 1, change: null, volume: 0, liquidity: 0 },
    { id: "d", symbol: "ZERO", name: "Zero", price: 0, change: 9, volume: 9, liquidity: 9 },
  ]);
  assert.equal(board.priced, 3);
  assert.equal(board.withChange, 2);
  assert.equal(board.up, 1);
  assert.equal(board.down, 1);
  assert.equal(board.gainers[0]?.symbol, "UP");
  assert.equal(board.losers[0]?.symbol, "DN");
  assert.equal(board.volume[0]?.symbol, "UP");
  assert.equal(board.deep[0]?.symbol, "DN");
  assert.equal(board.buckets.find((row) => row.label === "> 20%")?.n, 0);
  assert.equal(board.buckets.find((row) => row.label === "< -20%")?.n, 1);
});

test("a page is a slice of the whole book, not a second list", () => {
  const rows = [
    { id: "a", symbol: "AAA", name: "A", price: 2, change: 4, volume: 10, holders: 3 },
    { id: "b", symbol: "BBB", name: "B", price: 3, change: -2, volume: 90, holders: 0 },
    { id: "c", symbol: "CCC", name: "C", price: 1, change: 9, volume: 1, holders: 8 },
  ];
  const up = pageTape(rows, { lens: "up", sort: "holders", page: 0, size: 10 });
  assert.equal(up.total, 2);
  assert.equal(up.rows[0]?.symbol, "CCC");
  const named = pageTape(rows, { q: "bb", sort: "volume", size: 10 });
  assert.equal(named.total, 1);
  assert.equal(named.rows[0]?.symbol, "BBB");
});
