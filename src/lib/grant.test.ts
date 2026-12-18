import assert from "node:assert/strict";
import test from "node:test";
import { askGrant, grantMemo, parseGrant, parseRevoke, revokeMemo, spendGrant, type StoredGrant } from "./grant.ts";

const agent = "5MCbNsLHuGR1aghnEwWNLDnbRMVvQg1ThekF6mDNKtXs";

function row(over: Partial<StoredGrant> = {}): StoredGrant {
  return { scope: "move", subject: agent, capUsd: 5, spentUsd: 0, owner: "FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA", signature: "a".repeat(88), revoked: false, ...over };
}

test("a v1 memo names the scope, the subject, and the cap", () => {
  const parsed = parseGrant(grantMemo("worker.pay", 5, "usdc"));
  assert.deepEqual(parsed, { scope: "usdc", subject: "worker.pay", capUsd: 5 });
});

test("an older agent memo still counts as move", () => {
  const parsed = parseGrant(`SENDA GRANT ${agent} 5.00`);
  assert.equal(parsed?.scope, "move");
  assert.equal(parsed?.subject, agent);
});

test("move covers a send, and a trade grant does not cover a send", () => {
  assert.equal(askGrant([row()], { subject: agent, scope: "send", usd: 1 }).ok, true);
  assert.equal(askGrant([row({ scope: "trade" })], { subject: agent, scope: "send", usd: 1 }).ok, false);
});

test("a spent grant does not cover the next dollar", () => {
  const first = spendGrant([row()], { subject: agent, scope: "usdc", usd: 5 });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = askGrant(first.rows, { subject: agent, scope: "usdc", usd: 1 });
  assert.equal(second.ok, false);
});

test("a revoke memo names the grant signature", () => {
  const signature = "b".repeat(88);
  assert.equal(parseRevoke(revokeMemo(signature)), signature);
});
