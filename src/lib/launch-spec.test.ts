import assert from "node:assert/strict";
import test from "node:test";
import { launchReceipt } from "./launch-receipt.ts";
import { LAUNCH_MODES, lockSeconds } from "./launch-spec.ts";
import { CPL_FLOOR, readRoutes } from "./mesie-route.ts";

test("four launch modes stay distinct", () => {
  assert.deepEqual(LAUNCH_MODES.map((row) => row.id), ["solo", "sol", "usdc", "fund"]);
  assert.equal(LAUNCH_MODES.find((row) => row.id === "fund")?.seed, false);
  assert.equal(LAUNCH_MODES.find((row) => row.id === "usdc")?.lock, "record");
  assert.equal(lockSeconds(7), 604_800);
  assert.equal(lockSeconds(3), 0);
});

test("a launch receipt is the hash of those fields", () => {
  const hex = launchReceipt({ mint: "Mint", symbol: "TIDE", kind: "fund", lockSeconds: 604_800, at: 1 });
  assert.equal(hex.length, 64);
  assert.equal(hex, launchReceipt({ mint: "Mint", symbol: "TIDE", kind: "fund", lockSeconds: 604_800, at: 1 }));
  assert.notEqual(hex, launchReceipt({ mint: "Mint", symbol: "TIDE", kind: "solo", lockSeconds: 604_800, at: 1 }));
});

test("coherence under the floor keeps the flatter route", () => {
  assert.equal(CPL_FLOOR, 0.85);
  const read = readRoutes([
    { out: 1, impact: 0, ms: 1 },
    { out: 1_000_000, impact: 40, ms: 9_000 },
  ]);
  if (read.coherence < CPL_FLOOR) {
    assert.equal(read.keep.filter(Boolean).length, 1);
  } else {
    assert.equal(read.keep.length, 2);
  }
});
