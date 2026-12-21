import assert from "node:assert/strict";
import test from "node:test";
import { checkAccount, corridorById, deskPosts, price } from "./house-rails.ts";

test("Nigeria is the second book and does not call NIP", () => {
  const row = corridorById("ng-bank");
  assert.ok(row);
  assert.equal(row.desk, "nigeria");
  assert.equal(row.ccy, "NGN");
  assert.equal(row.feeBps, 50);
  assert.equal(row.feeUsd, 0.5);
  assert.equal(row.minUsd, 10);
  assert.equal(row.maxUsd, 5000);
  assert.equal(deskPosts(row.desk), "The Nigeria book posts the naira");
  assert.equal(row.rail.includes("NIP"), false);
});

test("a Nigerian account is 10 digits and the fee comes off $100", () => {
  const row = corridorById("ng-bank");
  assert.ok(row);
  assert.equal(checkAccount(row, { name: "Ada Okonkwo", bank: "GTBank", account: "0123456789" }), null);
  assert.match(checkAccount(row, { name: "Ada Okonkwo", bank: "GTBank", account: "123456789" }) || "", /10 digits/);
  assert.match(checkAccount(row, { name: "Ada", bank: "", account: "0123456789" }) || "", /bank/);
  const priced = price(100, 1400, row);
  assert.equal("error" in priced, false);
  if ("error" in priced) return;
  assert.equal(priced.feeUsd, 1);
  assert.equal(priced.netUsd, 99);
  assert.equal(priced.local, 138600);
});
