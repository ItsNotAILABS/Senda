import assert from "node:assert/strict";
import test from "node:test";
import { readZcashStatus } from "./zcash-status.mjs";

const LIVE = {
  status: "ready",
  service: "zinder-compat-lightwalletd",
  version: "0.43.0",
  network: "zcash-mainnet",
  served_visible_tip_height: 3700508,
  served_settled_tip_height: 3699508,
  served_epoch_age_seconds: 5,
};

test("a ready mainnet body is a tip, not a send", () => {
  const row = readZcashStatus(LIVE);
  assert.equal(row.ok, true);
  assert.equal(row.signs, false);
  assert.equal(row.holdsKey, false);
  assert.equal(row.visibleTip, 3700508);
  assert.match(row.line, /Visible tip 3,700,508/);
  assert.match(row.line, /does not send ZEC/);
});

test("a body that is not mainnet does not invent a tip", () => {
  const row = readZcashStatus({ status: "syncing", network: "zcash-testnet", served_visible_tip_height: 10 });
  assert.equal(row.ok, false);
  assert.equal(row.signs, false);
  assert.match(row.line, /did not give a mainnet tip/);
  assert.equal(row.line.includes("Visible tip"), false);
});
