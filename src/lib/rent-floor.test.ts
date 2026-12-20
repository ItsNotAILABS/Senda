import assert from "node:assert/strict";
import test from "node:test";
import { excessLamports } from "./rent-floor.ts";

test("surplus is only what sits above the live floor", () => {
  assert.equal(excessLamports(2_000_000, 890_880), 1_109_120);
  assert.equal(excessLamports(890_880, 890_880), 0);
  assert.equal(excessLamports(100, 890_880), 0);
  assert.equal(excessLamports(1.5, 100), 0);
});
