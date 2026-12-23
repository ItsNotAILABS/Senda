import assert from "node:assert/strict";
import test from "node:test";
import { readBlockchair, readZcashStatus, readZecPrice, statusFrom } from "./zcash-status.mjs";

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

test("a missed lightwallet uses the public height, and a quote is not a fill", () => {
  const missed = statusFrom({ status: "syncing", network: "zcash-testnet" }, { data: { blocks: 3706012 } });
  assert.equal(missed.ok, true);
  assert.equal(missed.source, "blockchair");
  assert.equal(missed.visibleTip, 3706012);
  assert.equal(missed.signs, false);
  assert.match(missed.line, /does not send ZEC/);
  const kept = statusFrom(LIVE, { data: { blocks: 1 } });
  assert.equal(kept.source, "lightwallet");
  assert.equal(kept.visibleTip, 3700508);
  assert.equal(readBlockchair({ data: { blocks: 12 } }), null);
  const price = readZecPrice({ zcash: { usd: 412.5, usd_24h_change: 1.2 } });
  assert.equal(price.ok, true);
  assert.equal(price.signs, false);
  assert.match(price.line, /not a fill/);
  assert.equal(readZecPrice({}).ok, false);
});
