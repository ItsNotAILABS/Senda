import assert from "node:assert/strict";
import test from "node:test";
import { theyReceive } from "./peer-cash.ts";

test("a fastest fill pays the handle one percent less", () => {
  assert.equal(theyReceive(50, 0), 50);
  assert.equal(theyReceive(50, 50), 49.75);
  assert.equal(theyReceive(50, 100), 49.5);
  assert.equal(theyReceive(50, 400), 49.5);
});
