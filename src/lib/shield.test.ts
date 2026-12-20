import assert from "node:assert/strict";
import test from "node:test";
import { burstFlag, caseKind, readSignature, tokenDeltas } from "./shield.ts";

test("a lending burst is flagged and a large leftover is kept", () => {
  const inner = Array.from({ length: 9 }, () => ({ programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" }));
  const file = readSignature("sig", {
    slot: 10,
    blockTime: 1_700_000_000,
    meta: {
      fee: 5000,
      innerInstructions: [{ instructions: inner }],
      preTokenBalances: [{ mint: "mint", owner: "pool", uiTokenAmount: { uiAmount: 10000 } }],
      postTokenBalances: [{ mint: "mint", owner: "pool", uiTokenAmount: { uiAmount: 4000 } }],
    },
    transaction: {
      message: {
        accountKeys: [{ pubkey: "attacker", signer: true }],
        instructions: [{ programId: "KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD" }],
      },
    },
  });
  assert.equal(file.flags.some((flag) => flag.line.includes("flash loan")), true);
  assert.equal(file.flows[0]?.delta, -6000);
  assert.equal(file.signers[0], "attacker");
});

test("three signatures inside twenty seconds is a burst, and a signature is not an address", () => {
  assert.equal(burstFlag([100, 108, 118])?.tone, "watch");
  assert.equal(burstFlag([100, 140]), null);
  assert.equal(caseKind("1".repeat(88)), "signature");
  assert.equal(caseKind("1".repeat(44)), "address");
});

test("unchanged balances are not a flow", () => {
  assert.equal(tokenDeltas([{ mint: "m", owner: "a", uiTokenAmount: { uiAmount: 2 } }], [{ mint: "m", owner: "a", uiTokenAmount: { uiAmount: 2 } }]).length, 0);
});
