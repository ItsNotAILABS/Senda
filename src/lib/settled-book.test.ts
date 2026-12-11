import assert from "node:assert/strict";
import test from "node:test";
import { booksFromWork, readBooks, type SettledSale } from "./settled-book.ts";

const now = Date.UTC(2026, 11, 2, 15);

test("four figures come off settled sales, and an alias only regroups them", () => {
  const sales: SettledSale[] = [
    { id: "a", at: Date.UTC(2026, 10, 30, 12), wallet: "W1", storefront: "shop", total: 21.16, tip: 2.76, discount: 1, items: [{ name: "Coffee", price: 18.4 }] },
    { id: "b", at: Date.UTC(2026, 11, 2, 10), wallet: "W2", storefront: "shop", total: 10, tip: 0, discount: 0, items: [{ name: "Coffee", price: 10 }] },
    { id: "old", at: Date.UTC(2026, 10, 29, 12), wallet: "W1", storefront: "shop", total: 99, tip: 0, discount: 0, items: [{ name: "Coffee", price: 99 }] },
    { id: "bad", at: 0, wallet: "W9", storefront: "shop", total: 5, tip: 0, discount: 0, items: [] },
  ];
  const book = readBooks(sales, { now, period: "week", aliases: [{ wallet: "W1", name: "Ada" }, { wallet: "W2", name: "Ada" }] });
  assert.equal(book.collected, 31.16);
  assert.equal(book.sales, 28.4);
  assert.equal(book.discounts, 1);
  assert.equal(book.gross, 32.16);
  assert.equal(book.skipped, 1);
  assert.equal(book.customers.length, 1);
  assert.equal(book.customers[0]?.payments, 2);
  assert.equal(book.customers[0]?.repeat, true);
  assert.deepEqual(book.customers[0]?.wallets, ["W1", "W2"]);
  assert.equal(book.footprint.payers, 2);
  assert.equal(book.footprint.merchants, 1);
  assert.equal("wallets" in book.footprint, false);
});

test("open work never enters, and a paid row with no payer is skipped", () => {
  const book = booksFromWork(
    [
      { id: "1", status: "open", signature: "", payer: "", paidAt: 0, createdAt: now, usd: 50, title: "Open", role: "need", poster: "P", worker: "" },
      { id: "2", status: "paid", signature: "x".repeat(32), payer: "", paidAt: now, createdAt: now, usd: 40, title: "Nameless", role: "need", poster: "P", worker: "W" },
      { id: "3", status: "paid", signature: "y".repeat(32), payer: "PAYER", paidAt: now, createdAt: now - 86_400_000, usd: 20, title: "Done", role: "need", poster: "P", worker: "W" },
    ],
    { now, period: "day" },
  );
  assert.equal(book.collected, 20);
  assert.equal(book.customers.length, 1);
  assert.equal(book.customers[0]?.wallets[0], "PAYER");
  assert.equal(book.skipped, 1);
  assert.equal(book.sales, 20);
  assert.equal(book.discounts, 0);
});
