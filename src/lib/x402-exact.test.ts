import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { exactRequirement, SOLANA_DEVNET, SOLANA_MAINNET, USDC_MAINNET } from "./x402-exact.ts";
import { asSettlement, matchExact, payeeAccount, SOLANA_EXACT_NETWORK } from "./x402-proof.ts";

const payee = Keypair.generate().publicKey.toBase58();

test("ten cents is 100000 base units on Solana mainnet exact", () => {
  const row = exactRequirement({ payTo: payee, usd: 0.1, description: "Liquidity brief", url: "/agents/meter" });
  assert.ok(!("error" in row));
  if ("error" in row) return;
  assert.equal(row.x402Version, 2);
  assert.equal(row.accepts[0].scheme, "exact");
  assert.equal(row.accepts[0].network, SOLANA_MAINNET);
  assert.notEqual(row.accepts[0].network, SOLANA_DEVNET);
  assert.equal(row.accepts[0].amount, "100000");
  assert.equal(row.accepts[0].asset, USDC_MAINNET);
  assert.equal(row.accepts.length, 1);
});

test("a different amount is not a proof of this ticket", () => {
  const dest = payeeAccount(payee);
  const row = matchExact({
    err: null,
    moves: [{ mint: USDC_MAINNET, destination: dest, authority: payee, tokenAmount: { amount: "1" } }],
    payTo: payee,
    amount: "100000",
  });
  assert.equal(row.ok, false);
});

test("the exact USDC transfer is a proof", () => {
  const dest = payeeAccount(payee);
  const row = matchExact({
    err: null,
    moves: [{ mint: USDC_MAINNET, destination: dest, authority: payee, tokenAmount: { amount: "100000" } }],
    payTo: payee,
    amount: "100000",
  });
  assert.equal(row.ok, true);
  if (row.ok) assert.equal(row.payer, payee);
});

test("a match becomes a settlement receipt", () => {
  const row = asSettlement({
    signature: "sig",
    payer: payee,
    payTo: payee,
    amount: "100000",
    resource: "/liquify",
    at: "2026-12-08T00:00:00.000Z",
  });
  assert.equal(row.success, true);
  assert.equal(row.transaction, "sig");
  assert.equal(row.network, SOLANA_EXACT_NETWORK);
  assert.equal(row.amount, "100000");
  assert.equal(row.resource, "/liquify");
  assert.equal(row.payer, payee);
});

test("a ticket over $100 is refused", () => {
  assert.deepEqual(exactRequirement({ payTo: payee, usd: 250, description: "Too big", url: "/agents/meter" }), {
    error: "An exact ticket is $0.01 to $100.",
  });
});
