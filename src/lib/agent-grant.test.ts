import assert from "node:assert/strict";
import test from "node:test";
import { grantMemo, parseGrant } from "./agent-grant.ts";

test("the older import still builds a grant memo", () => {
  const agent = "5MCbNsLHuGR1aghnEwWNLDnbRMVvQg1ThekF6mDNKtXs";
  const parsed = parseGrant(grantMemo(agent, 5));
  assert.equal(parsed?.subject, agent);
  assert.equal(parsed?.scope, "move");
  assert.equal(parsed?.capUsd, 5);
});
