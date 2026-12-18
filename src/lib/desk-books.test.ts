import assert from "node:assert/strict";
import test from "node:test";
import { dayBooks, inferCost, QUIET, seatDay, sendProfit, tradeProfit, traderBook, XAI } from "./desk-books.ts";

test("a quiet desk turn costs under a cent at the published xAI rate", () => {
  const cost = inferCost(QUIET, XAI.desk);
  assert.equal(cost, 0.009);
  assert.ok(cost < 0.02);
});

test("a send is 0.10%, a market is 0.10%, a maker order is 0.05%, and a convert is free", () => {
  assert.equal(sendProfit(4), 0);
  assert.equal(sendProfit(200), 0.2);
  assert.equal(sendProfit(1000), 1);
  assert.equal(tradeProfit(25, "hand"), 0.025);
  assert.equal(tradeProfit(250, "hand"), 0.25);
  assert.equal(tradeProfit(25, "batch"), 0.025);
  assert.equal(tradeProfit(250, "agent"), 0.25);
  assert.equal(tradeProfit(1000, "batch"), 1);
  assert.equal(tradeProfit(25, "order"), 0.0125);
  assert.equal(tradeProfit(25, "convert"), 0);
});

test("chat profit covers ten free brief turns, and a thousand traders are ten times one hundred", () => {
  const books = dayBooks(false);
  const chat = books.find((row) => row.id === "chat")!;
  const free = books.find((row) => row.id === "free")!;
  assert.ok(chat.profit > Math.abs(free.profit));
  const one = seatDay(1, false);
  const many = seatDay(1000, false);
  assert.equal(Math.round((many.profit / 1000) * 10_000) / 10_000, one.profit);
  const hundred = traderBook(100);
  const thousand = traderBook(1000);
  assert.equal(Math.round(thousand.send / hundred.send), 10);
  assert.ok(hundred.trade > 0);
  assert.equal(Math.round((thousand.trade / hundred.trade) * 100) / 100, 10);
  assert.ok(hundred.bands[3].tradeEach > 0);
  assert.ok(thousand.chatCost > hundred.chatCost);
});
