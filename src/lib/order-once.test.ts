import assert from "node:assert/strict";
import test from "node:test";
import { secondSignature } from "./order-once.ts";

test("a standing order never asks the wallet again", () => {
  for (const kind of ["market", "limit", "stop", "twap", "stock"] as const) {
    const row = secondSignature(kind);
    assert.equal(row.ask, false);
    assert.match(row.why, /not asked again/);
  }
});
