import assert from "node:assert/strict";
import test from "node:test";
import { Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { MEMO_PROGRAM, assertUnlabeled, readTransferAmount, usdcTransferIx } from "./bear-plan.ts";
import { bearerLink, makeBearer, openBearer } from "./bear-link.ts";

test("a bearer payment is the amount you chose, and it is not a note", () => {
  const from = Keypair.generate();
  const to = Keypair.generate();
  const source = Keypair.generate().publicKey;
  const dest = Keypair.generate().publicKey;
  const ix = usdcTransferIx(source, dest, from.publicKey, 2_500_000n);
  assert.equal(readTransferAmount(ix.data), 2_500_000n);
  assert.equal(ix.data[0], 3);
  assertUnlabeled([ix]);
  const memo = new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: new Uint8Array([1]) });
  assert.throws(() => assertUnlabeled([ix, memo]), /note/);
  assert.notEqual(from.publicKey.toBase58(), to.publicKey.toBase58());
});

test("a split is a second code, and the label is not a wallet", () => {
  const parent = makeBearer();
  const child = makeBearer();
  assert.notEqual(parent.address, child.address);
  const opened = openBearer(bearerLink(child.secret, "rent"));
  assert.equal(opened?.address, child.address);
  assert.equal(opened?.label, "rent");
  assert.equal(opened?.secret.length, 64);
  assert.ok(PublicKey.isOnCurve(opened!.address));
});
