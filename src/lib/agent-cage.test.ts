import assert from "node:assert/strict";
import test from "node:test";
import { DRAWDOWN_STOP, LIVE_DAY, LIVE_ORDER, PAPER_TO_LIVE, cage } from "./agent-cage.ts";

const open = {
  paused: false,
  armedLive: false,
  paperFills: 0,
  spentToday: 0,
  drawdown: 0,
};

test("withdraw is refused even after live is armed", () => {
  const v = cage({ ...open, act: "withdraw", usd: 10, armedLive: true, paperFills: PAPER_TO_LIVE });
  assert.equal(v.ok, false);
  if (!v.ok) assert.match(v.line, /cannot withdraw/);
});

test("a fresh house stays on paper and does not sign", () => {
  const v = cage({ ...open, act: "trade", usd: 40, side: "buy" });
  assert.equal(v.ok, true);
  if (v.ok) {
    assert.equal(v.lane, "paper");
    assert.match(v.line, /Nothing was signed/);
  }
});

test("paper fills alone do not arm live", () => {
  const v = cage({ ...open, act: "send", usd: 10, paperFills: PAPER_TO_LIVE, armedLive: false });
  assert.equal(v.ok, true);
  if (v.ok) assert.equal(v.lane, "paper");
});

test("live clips to the order cap and the day room", () => {
  const v = cage({ ...open, act: "trade", usd: 80, side: "buy", armedLive: true, paperFills: PAPER_TO_LIVE, spentToday: 90 });
  assert.equal(v.ok, true);
  if (v.ok) {
    assert.equal(v.lane, "live");
    assert.equal(v.usd, Math.min(LIVE_ORDER, LIVE_DAY - 90));
  }
});

test("a used day cap signs nothing", () => {
  const v = cage({ ...open, act: "trade", usd: 10, side: "buy", armedLive: true, paperFills: 8, spentToday: LIVE_DAY });
  assert.equal(v.ok, false);
});

test("drawdown stops a buy and still allows a sell", () => {
  const buy = cage({ ...open, act: "trade", usd: 10, side: "buy", drawdown: DRAWDOWN_STOP + 0.01, armedLive: true, paperFills: 8 });
  const sell = cage({ ...open, act: "trade", usd: 10, side: "sell", drawdown: DRAWDOWN_STOP + 0.01, armedLive: true, paperFills: 8 });
  assert.equal(buy.ok, false);
  assert.equal(sell.ok, true);
  if (sell.ok) assert.equal(sell.lane, "live");
});

test("pause stops a watch", () => {
  const v = cage({ ...open, act: "watch", usd: 0, paused: true });
  assert.equal(v.ok, false);
});
