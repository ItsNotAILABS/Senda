import assert from "node:assert/strict";
import test from "node:test";
import { SENDA_USDC } from "./senda-receive.ts";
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

test("a ten basis point split is a bearer fund, and the fee account is named", () => {
  const file = readSignature("sig", {
    meta: {
      preTokenBalances: [{ mint: "usdc", owner: "payer", uiTokenAmount: { uiAmount: 10 } }],
      postTokenBalances: [
        { mint: "usdc", owner: "payer", uiTokenAmount: { uiAmount: 0 } },
        { mint: "usdc", owner: "ticket", uiTokenAmount: { uiAmount: 9.99 } },
        { mint: "usdc", owner: SENDA_USDC, uiTokenAmount: { uiAmount: 0.01 } },
      ],
    },
  });
  assert.equal(file.flags.some((flag) => flag.line.includes("bearer fund")), true);
  assert.equal(file.flags.some((flag) => flag.line.includes("desk fee account")), true);
});

test("an even split is not a bearer fund", () => {
  const file = readSignature("sig", {
    meta: {
      postTokenBalances: [
        { mint: "usdc", owner: "a", uiTokenAmount: { uiAmount: 5 } },
        { mint: "usdc", owner: "b", uiTokenAmount: { uiAmount: 5 } },
      ],
    },
  });
  assert.equal(file.flags.some((flag) => flag.line.includes("bearer fund")), false);
  assert.equal(file.flags.some((flag) => flag.line.includes("sweep")), false);
});

test("SOL beside the signature fee is the capsule engine", () => {
  const file = readSignature("sig", {
    meta: {
      fee: 5000,
      preBalances: [2_000_000_000, 0],
      postBalances: [1_998_395_000, 1_600_000],
    },
    transaction: { message: { accountKeys: [{ pubkey: "payer", signer: true }, { pubkey: "ticket", signer: false }] } },
  });
  assert.equal(file.flags.some((flag) => flag.line.includes("capsule engine")), true);
  assert.equal(file.flags.some((flag) => flag.line.includes("0.0016")), true);
});

test("an account going to zero is a sweep, and a failed one is not", () => {
  const live = readSignature("sig", {
    meta: {
      preTokenBalances: [{ mint: "usdc", owner: "ticket", uiTokenAmount: { uiAmount: 9.99 } }],
      postTokenBalances: [
        { mint: "usdc", owner: "ticket", uiTokenAmount: { uiAmount: 0 } },
        { mint: "usdc", owner: "claimer", uiTokenAmount: { uiAmount: 9.99 } },
      ],
    },
  });
  assert.equal(live.flags.some((flag) => flag.line.includes("sweep")), true);
  const failed = readSignature("sig", {
    meta: {
      err: "failed",
      preTokenBalances: [{ mint: "usdc", owner: "ticket", uiTokenAmount: { uiAmount: 9.99 } }],
      postTokenBalances: [{ mint: "usdc", owner: "claimer", uiTokenAmount: { uiAmount: 9.99 } }],
    },
  });
  assert.equal(failed.flags.some((flag) => flag.line.includes("sweep")), false);
});
