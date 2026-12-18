import assert from "node:assert/strict";
import test from "node:test";
import { holdingsOf, scanUniverse, tokenOf, type SnapToken } from "./lab-universe.ts";

function row(symbol: string, change: number, vol: number): SnapToken {
  return { symbol, mint: symbol, price: 1, change24h: change, vol24h: vol };
}

test("the scan keeps the million-dollar book and sorts change from high to low", () => {
  const book = [row("A", 1, 2_000_000), row("B", 9, 500), row("C", -4, 3_000_000), row("D", 3, 8_000_000), row("E", null as unknown as number, 4_000_000)];
  book[4] = { ...book[4], change24h: null };
  const scan = scanUniverse(book);
  assert.equal(scan.universe, 5);
  assert.equal(scan.liquid, 4);
  assert.deepEqual(scan.gainers.map((item) => item.symbol), ["D", "A", "E", "C"]);
  assert.equal(tokenOf(book, "sol"), null);
  assert.equal(tokenOf([row("SOL", 1, 9_000_000)], "sol")?.symbol, "SOL");
  assert.equal(holdingsOf(book, [{ symbol: "A", mint: "A", ui: 2 }, { symbol: "Z", mint: "Z", ui: 1 }]).length, 1);
});
