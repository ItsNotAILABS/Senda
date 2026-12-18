import assert from "node:assert/strict";
import test from "node:test";
import { admit, defaultPolicy } from "./sign-policy.ts";

const now = Date.parse("2026-11-28T12:00:00Z");

test("a dollar inside the cap is reserved and the rest of the day is left", () => {
  const row = admit(defaultPolicy(now), 1, now);
  assert.equal(row.ok, true);
  if (row.ok) {
    assert.equal(row.next.spentUsd, 1);
    assert.equal(row.leftUsd, 4);
  }
});

test("a second send that crosses the day cap is not signed", () => {
  const first = admit(defaultPolicy(now), 1, now);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = admit(first.next, 5, now);
  assert.equal(second.ok, false);
  if (!second.ok) assert.match(second.why, /Nothing was signed/);
});

test("a raised file cannot pass the hard ceilings", () => {
  const policy = { ...defaultPolicy(now), maxUsd: 100, dayUsd: 1000, network: "mainnet" as "devnet" };
  const row = admit(policy, 6, now);
  assert.equal(row.ok, false);
});

test("the next day starts again", () => {
  const used = admit(defaultPolicy(now), 1, now);
  assert.equal(used.ok, true);
  if (!used.ok) return;
  const next = admit(used.next, 1, Date.parse("2026-11-29T00:00:00Z"));
  assert.equal(next.ok, true);
  if (next.ok) assert.equal(next.next.spentUsd, 1);
});
