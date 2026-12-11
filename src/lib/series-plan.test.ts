import assert from "node:assert/strict";
import test from "node:test";
import { planSeries } from "./series-plan.ts";

test("a series fits in one note and will not take the whole balance", () => {
  const plan = planSeries(10_000, 1000, 8);
  if ("error" in plan) throw new Error(plan.error);
  assert.equal(plan.totalCents, 8000);
  assert.match(planSeries(10_000, 1000, 9).error || "", /8/);
  assert.match(planSeries(8000, 1000, 8).error || "", /whole balance/);
});
