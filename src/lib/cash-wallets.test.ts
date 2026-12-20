import assert from "node:assert/strict";
import test from "node:test";
import { CASH_WALLETS } from "./cash-wallets.ts";

test("the cash directory is the named wallets, not Green Dot", () => {
  assert.equal(CASH_WALLETS.length, 20);
  assert.equal(CASH_WALLETS.some((row) => /green dot/i.test(row.name)), false);
  assert.deepEqual(
    CASH_WALLETS.map((row) => row.name),
    ["Dana", "DaviPlata", "ESewa", "EtisalatCash", "EzCash", "GCash", "GoPay", "GrabPay", "Khalti", "MoMo", "Nagad", "Nequi", "OrangeCash", "Ovo", "PayMaya", "Plin", "Shopee Pay", "TNG Wallet", "VodafoneCash", "Yape"],
  );
});
