import assert from "node:assert/strict";
import test from "node:test";
import { BOOK_FILLS, place, type Resting } from "./own-book.ts";

test("thirty-two fills clear in one placement and the price is the maker's", () => {
  const asks: Resting[] = Array.from({ length: 40 }, (_, i) => ({ id: `a${i}`, side: "ask", price: 100 + i, size: 1, at: i, trader: `m${i}` }));
  const done = place(asks, { id: "t", side: "bid", kind: "limit", price: 10_000, size: 40, at: 100, trader: "taker" });
  assert.equal(done.fills.length, BOOK_FILLS);
  assert.equal(done.fills[0]?.price, 100);
  assert.equal(done.fills[31]?.price, 131);
  assert.equal(done.rested, true);
  assert.equal(done.book.find((row) => row.id === "t")?.size, 8);
  assert.equal(done.fills[0]?.fee, 0);
  assert.equal(done.fills[31]?.fee, Math.floor((131 * 10) / 10_000));
});

test("fill-or-kill and post-only leave the book untouched", () => {
  const book: Resting[] = [{ id: "a", side: "ask", price: 50, size: 2, at: 1, trader: "m" }];
  const fok = place(book, { id: "t", side: "bid", kind: "fok", price: 50, size: 5, at: 2, trader: "taker" });
  assert.equal(fok.fills.length, 0);
  assert.equal(fok.book.length, 1);
  const post = place(book, { id: "p", side: "bid", kind: "post", price: 50, size: 1, at: 3, trader: "taker" });
  assert.match(post.error || "", /Post-only/);
  assert.equal(post.book.length, 1);
});
