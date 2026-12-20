import assert from "node:assert/strict";
import test from "node:test";
import { parseStore, payMemo, storeMemo } from "./store-link.ts";

const store = {
  name: "North desk",
  lines: [
    { sku: "hat", kind: "item" as const, usd: 25, title: "Wool hat" },
    { sku: "seat", kind: "software" as const, usd: 12.5, title: "Seat for a year" },
  ],
};

test("a store memo round-trips and the pay text does not include the title", () => {
  const parsed = parseStore(storeMemo(store));
  assert.equal(parsed?.name, "North desk");
  assert.equal(parsed?.lines[1]?.usd, 12.5);
  assert.equal(payMemo("a".repeat(88), "seat"), "STORE aaaaaaaa seat");
});

test("a changed price in the memo is not a store", () => {
  const text = storeMemo(store).replace("25.00", "0.50extra");
  assert.equal(parseStore(text), null);
});

test("a hidden direction mark is not a name", () => {
  assert.throws(() => storeMemo({ ...store, name: "Shop\u202e" }));
});
