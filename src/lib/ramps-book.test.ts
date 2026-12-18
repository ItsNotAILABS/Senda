import assert from "node:assert/strict";
import test from "node:test";
import { applyStatus, hintId, remember } from "./ramps-book.ts";

test("a webhook hint does not become a pickup code", () => {
  const id = hintId({ rampsTransactionId: "tx_1", referenceNumber: "12345678", status: "completed" });
  assert.equal(id, "tx_1");
  const rows = remember([], { id, wallet: "FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA", status: "funds_received" });
  assert.equal(rows[0]?.reference, "");
  const early = applyStatus(rows[0]!, { status: "funds_received", referenceNumber: "12345678" });
  assert.equal(early.reference, "");
  const ready = applyStatus(early, { status: "completed", referenceNumber: "12345678" });
  assert.equal(ready.reference, "12345678");
  const paid = applyStatus(ready, { status: "paid_out" });
  assert.equal(paid.status, "paid_out");
  assert.equal(paid.reference, "12345678");
});
