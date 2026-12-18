import assert from "node:assert/strict";
import test from "node:test";
import { ICP_LEDGERS, icpTransfer } from "./icp-money.ts";

test("ckUSDC is the published ledger and a transfer does not sign", () => {
  const usdc = ICP_LEDGERS.find((row) => row.symbol === "ckUSDC");
  assert.equal(usdc?.ledger, "xevnm-gaaaa-aaaar-qafnq-cai");
  assert.equal(usdc?.minter, "sv3dd-oaaaa-aaaar-qacoa-cai");
  const sol = ICP_LEDGERS.find((row) => row.symbol === "ckSOL");
  assert.match(sol?.line || "", /other direction/);
  assert.equal(icpTransfer().ok, false);
});
