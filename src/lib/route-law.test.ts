import assert from "node:assert/strict";
import test from "node:test";
import { refuseOnlyVenue, routeLaw } from "./route-law.ts";

test("the route law refuses a single venue", () => {
  assert.equal(routeLaw().signs, false);
  assert.ok(routeLaw().venues.length > 1);
  assert.throws(() => refuseOnlyVenue("Jupiter"), /not one venue/);
  refuseOnlyVenue(null);
  refuseOnlyVenue("");
});
