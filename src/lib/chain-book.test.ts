import assert from "node:assert/strict";
import test from "node:test";
import { isSig, solscanTx } from "./chain-book.ts";

const SIG = "5".repeat(88);

test("a real signature is a Solscan transaction", () => {
  assert.equal(isSig(SIG), true);
  assert.equal(solscanTx(SIG), `https://solscan.io/tx/${SIG}`);
});

test("a signature that is not one does not leave the explorer", () => {
  assert.equal(isSig("javascript:alert(1)"), false);
  assert.equal(solscanTx("https://evil.example/tx"), "https://solscan.io");
  assert.equal(solscanTx(""), "https://solscan.io");
});
