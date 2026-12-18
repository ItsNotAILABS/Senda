import assert from "node:assert/strict";
import test from "node:test";
import { creditOnce, walletOf } from "./user-hold.ts";

test("a receipt opens a login once, and a wallet is not an email", () => {
  const opened = creditOnce(500, false);
  const replay = creditOnce(500, true);
  assert.equal(opened.ok && opened.applied, true);
  assert.equal(replay.ok && replay.applied, false);
  assert.equal(creditOnce(0, false).ok, false);
  assert.equal(walletOf("BzRXEFVkvjXTWdRxuVT6HpGEuToJA7C4C3XpD3C5wJMA"), "BzRXEFVkvjXTWdRxuVT6HpGEuToJA7C4C3XpD3C5wJMA");
  assert.equal(walletOf("person@example.com"), "");
});
