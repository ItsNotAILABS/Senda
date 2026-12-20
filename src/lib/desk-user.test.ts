import assert from "node:assert/strict";
import test from "node:test";
import { openUser, readUser } from "./desk-user.ts";

const A = "1".repeat(32);
const B = "2".repeat(32);

test("two wallets are two users", () => {
  const first = openUser(A, "es");
  const second = openUser(B, "en");
  assert.equal(first.ok && first.user.lang, "es");
  assert.equal(second.ok, true);
  assert.equal(readUser(B, first.ok ? first.user : null), null);
  assert.equal(readUser(A, first.ok ? first.user : null)?.wallet, A);
  assert.equal(openUser("nope", "en").ok, false);
  assert.equal(openUser("C".repeat(32), "fr").ok && openUser("C".repeat(32), "fr").ok, true);
});
