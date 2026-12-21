import assert from "node:assert/strict";
import test from "node:test";
import { coverCheck, explainPayment } from "./payment-error.ts";

test("a short balance is refused before a payment", () => {
  const short = coverCheck(5_000_000, 0.01);
  assert.equal(short.ok, false);
  if (!short.ok) assert.match(short.why, /Nothing was sent/);
  assert.equal(coverCheck(20_000_000, 0.01).ok, true);
});

test("a raw filesystem error never reaches a money screen", () => {
  const raw = explainPayment(new Error("ENOENT: no such file or directory, mkdir '/workspace/data'"));
  assert.match(raw, /no book to store/);
  assert.equal(raw.includes("/workspace"), false);
  assert.equal(/ENOENT|mkdir/.test(raw), false);
});
test("a declined wallet and a submitted signature stay distinct", () => {
  assert.match(explainPayment(new Error("User rejected the request.")), /Nothing was sent/);
  assert.match(explainPayment(new Error("Submitted abc. It was not confirmed. Do not send it again.")), /Do not send it again/);
  assert.match(explainPayment(new Error("Unexpected error")), /Nothing moved/);
  assert.match(explainPayment(new Error("This dApp could be malicious")), /Nothing moved/);
});
