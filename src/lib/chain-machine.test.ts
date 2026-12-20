import assert from "node:assert/strict";
import test from "node:test";
import { chainKind, formatAtoms, parseAccount, parseTx, speakAccount, speakTx } from "./chain-machine.ts";

const ALICE = "Alice11111111111111111111111111111111111";
const BOB = "Bob1111111111111111111111111111111111111";
const PAYER = "Payer11111111111111111111111111111111111";

test("only an address or a signature is a chain read", () => {
  assert.equal(chainKind(PAYER), "account");
  assert.equal(chainKind("1".repeat(88)), "tx");
  assert.equal(chainKind("mkdir /workspace/data"), "");
  assert.equal(chainKind("https://solscan.io/tx/abc"), "");
  assert.equal(formatAtoms("-1500000", 6, true), "-1.5");
});

test("an account is SOL, the tokens that are not zero, and recent signatures", () => {
  const tokens = JSON.parse(
    '{"value":[{"account":{"data":{"parsed":{"info":{"mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","tokenAmount":{"amount":"1500000","decimals":6,"uiAmountString":"1.5"}}}}}},{"account":{"data":{"parsed":{"info":{"mint":"So11111111111111111111111111111111111111112","tokenAmount":{"amount":"0","decimals":9,"uiAmountString":"0"}}}}}}]}',
  );
  const signatures = JSON.parse(
    '[{"signature":"sig-landed","slot":9,"err":null,"blockTime":100},{"signature":"sig-failed","slot":8,"err":{"InstructionError":[0,"Custom"]},"blockTime":null}]',
  );
  const tape = parseAccount(PAYER, { value: 2_500_000_000 }, tokens, signatures, "solana-rpc.publicnode.com", true);
  assert.equal(tape.sol, "2.5");
  assert.equal(tape.tokens.length, 1);
  assert.equal(tape.tokens[0]?.ui, "1.5");
  assert.equal(tape.recent[1]?.err, true);
  const said = speakAccount(tape);
  assert.match(said, /Nothing was signed/);
  assert.equal(said.includes("ENOENT"), false);
  assert.equal(said.includes("/workspace"), false);
});

test("a transaction is fee, SOL deltas, and token deltas, including a new receiver", () => {
  const body = JSON.parse(
    '{"slot":42,"blockTime":1700000000,"meta":{"err":null,"fee":5000,"preBalances":[1000000000,0,0],"postBalances":[999995000,0,0],"preTokenBalances":[{"accountIndex":1,"mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","owner":"ALICE","uiTokenAmount":{"amount":"5000000","decimals":6}}],"postTokenBalances":[{"accountIndex":1,"mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","owner":"ALICE","uiTokenAmount":{"amount":"4000000","decimals":6}},{"accountIndex":2,"mint":"EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","owner":"BOB","uiTokenAmount":{"amount":"1000000","decimals":6}}]},"transaction":{"message":{"accountKeys":[{"pubkey":"PAYER"},{"pubkey":"ata-alice"},{"pubkey":"ata-bob"}]}}}',
  ) as {
    meta: { preTokenBalances: Array<{ owner: string }>; postTokenBalances: Array<{ owner: string }> };
    transaction: { message: { accountKeys: Array<{ pubkey: string }> } };
  };
  body.meta.preTokenBalances[0].owner = ALICE;
  body.meta.postTokenBalances[0].owner = ALICE;
  body.meta.postTokenBalances[1].owner = BOB;
  body.transaction.message.accountKeys[0].pubkey = PAYER;
  const tape = parseTx("1".repeat(88), body, "api.mainnet-beta.solana.com");
  assert.equal(tape.found, true);
  assert.equal(tape.failed, false);
  assert.equal(tape.feeSol, "0.000005");
  assert.equal(tape.sol.length, 1);
  assert.equal(tape.sol[0]?.sol, "-0.000005");
  assert.equal(tape.sol[0]?.address, PAYER);
  const alice = tape.tokens.find((row) => row.owner === ALICE);
  const bob = tape.tokens.find((row) => row.owner === BOB);
  assert.equal(alice?.ui, "-1");
  assert.equal(bob?.ui, "+1");
  assert.match(speakTx(tape), /Landed\. Slot 42/);
  assert.equal(parseTx("1".repeat(88), null, "node").found, false);
});
