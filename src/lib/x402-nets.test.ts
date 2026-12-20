import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { x402Ticket } from "./x402-nets.ts";

const sol = Keypair.generate().publicKey.toBase58();
const evm = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

test("a Solana payee gets one exact ticket and no cut under $5", () => {
  const row = x402Ticket({ payTo: sol, usd: 0.25, description: "Liquidity brief", url: "/liquify" });
  assert.ok(!("error" in row));
  if ("error" in row) return;
  assert.equal(row.accepts.length, 1);
  assert.equal(row.accepts[0].network.startsWith("solana:"), true);
  assert.equal(row.accepts[0].amount, "250000");
  assert.equal(row.fee.usd, 0);
  assert.equal(row.accepts[0].extra.feeBps, 0);
});

test("five dollars adds the same 10 bps cut, on top, not inside the ticket", () => {
  const row = x402Ticket({ payTo: sol, usd: 5, description: "Liquidity brief", url: "/liquify" });
  assert.ok(!("error" in row));
  if ("error" in row) return;
  assert.equal(row.accepts[0].amount, "5000000");
  assert.equal(row.fee.usd, 0.01);
  assert.equal(row.fee.bps, 10);
});

test("one Ethereum address is offered on every EVM chain, with BNB's 18 decimals", () => {
  const row = x402Ticket({ payTo: evm, usd: 1, description: "Liquidity brief", url: "/liquify" });
  assert.ok(!("error" in row));
  if ("error" in row) return;
  assert.equal(row.accepts.some((item) => item.id === "solana"), false);
  assert.equal(row.accepts.find((item) => item.id === "base")?.amount, "1000000");
  assert.equal(row.accepts.find((item) => item.id === "bnb")?.amount, "1000000000000000000");
  assert.equal(row.accepts.every((item) => item.payTo === evm), true);
});
