import assert from "node:assert/strict";
import test from "node:test";
import { Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { FEE_BPS, FEE_OWNER, MEMO_PROGRAM, assertUnlabeled, claimDest, fundSteps, readTransferAmount, splitFund, usdcTransferIx, witnessOf } from "./bear-plan.ts";
import { bearerLink, makeBearer, openBearer } from "./bear-link.ts";

test("the bearer fee is 0.10% and it lands in Account 2 cash", () => {
  assert.equal(FEE_BPS, 10n);
  assert.equal(FEE_OWNER, "BzRXEFVkvjXTWdRxuVT6HpGEuToJA7C4C3XpD3C5wJMA");
  const cut = splitFund(10_000_000n);
  assert.equal(cut.fee, 10_000n);
  assert.equal(cut.ticket, 9_990_000n);
});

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

test("a fresh mint funds the ticket and opens the fee account first, at 10 bps", () => {
  const cut = splitFund(1_000_000n);
  assert.equal(cut.fee, (1_000_000n * FEE_BPS) / 10_000n);
  assert.equal(cut.ticket + cut.fee, 1_000_000n);
  assert.deepEqual(fundSteps(false, cut.fee, false), ["create-dest", "create-fee", "transfer-ticket", "transfer-fee"]);
  assert.deepEqual(fundSteps(true, 0n, false), ["transfer-ticket"]);
  const dust = splitFund(9_999n);
  assert.equal(dust.fee, 9n);
  assert.equal(dust.ticket, 9_990n);
  assert.deepEqual(fundSteps(false, dust.fee, false), ["create-dest", "create-fee", "transfer-ticket", "transfer-fee"]);
  assert.equal(splitFund(999n).fee, 0n);
  assert.deepEqual(fundSteps(false, 0n, false), ["create-dest", "transfer-ticket"]);
});

test("a claim is final, failed, or still confirming, and the gain names the wallet", () => {
  assert.equal(witnessOf(undefined, false), "confirming");
  assert.equal(witnessOf({ confirmationStatus: "processed" }, true), "confirming");
  assert.equal(witnessOf({ confirmationStatus: "finalized" }, true), "final");
  assert.equal(witnessOf({ err: { InstructionError: [0, "Custom"] } }, true), "failed");
  const bearer = "Bear111";
  const to = "User111";
  assert.equal(
    claimDest(
      {
        meta: {
          preTokenBalances: [{ owner: bearer, uiTokenAmount: { amount: "1000000" } }],
          postTokenBalances: [
            { owner: bearer, uiTokenAmount: { amount: "0" } },
            { owner: to, uiTokenAmount: { amount: "999000" } },
          ],
        },
      },
      bearer,
    ),
    to,
  );
  const house = "FeeHouse";
  assert.equal(
    claimDest(
      {
        meta: {
          preTokenBalances: [],
          postTokenBalances: [
            { owner: bearer, uiTokenAmount: { amount: "999000" } },
            { owner: house, uiTokenAmount: { amount: "1000" } },
          ],
        },
      },
      bearer,
    ),
    "",
  );
  assert.equal(
    claimDest(
      {
        meta: {
          preTokenBalances: [{ owner: bearer, uiTokenAmount: { amount: "1000" } }],
          postTokenBalances: [
            { owner: bearer, uiTokenAmount: { amount: "400" } },
            { owner: to, uiTokenAmount: { amount: "600" } },
          ],
        },
      },
      bearer,
    ),
    "",
  );
});
