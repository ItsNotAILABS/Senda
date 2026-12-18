import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { scoreAgent } from "./verify.ts";

const wallet = Keypair.generate().publicKey.toBase58();

test("a built ticket is not a live payment pass", () => {
  const row = scoreAgent({
    name: "Desk",
    maxUsd: 25,
    cap: 100,
    wallet,
    book: "Pacifica SOL mid $140.",
    trade: "buy $25 of SOL\nLiquify ranks Jupiter first.",
    settlement: null,
  }, "2026-12-08T00:00:00.000Z");
  assert.equal(row.schema, "senda.agent.verify.v1");
  assert.equal(row.liveTotal, 5);
  assert.equal(row.livePassed, 4);
  const ticket = row.checks.find((item) => item.id === "ticket");
  const payment = row.checks.find((item) => item.id === "settlement");
  assert.equal(ticket?.kind, "declared");
  assert.equal(ticket?.pass, true);
  assert.equal(payment?.pass, false);
  assert.match(row.share, /4 of 5 live checks passed/);
});

test("a settlement is the payment pass", () => {
  const row = scoreAgent({
    name: "Desk",
    maxUsd: 25,
    cap: 100,
    wallet,
    book: "Phoenix SOL mid $140.",
    trade: "buy $25 of SOL\nLiquify ranks Raydium first.",
    settlement: { transaction: "abc123signature", amount: "100000" },
  });
  assert.equal(row.livePassed, 5);
  assert.equal(row.checks.find((item) => item.id === "settlement")?.pass, true);
});

test("no wallet fails closed", () => {
  const row = scoreAgent({
    name: "Desk",
    maxUsd: 25,
    cap: 100,
    wallet: "",
    book: null,
    trade: null,
    settlement: null,
  });
  assert.equal(row.livePassed, 1);
  assert.equal(row.checks.find((item) => item.id === "wallet")?.pass, false);
  assert.equal(row.checks.find((item) => item.id === "ticket")?.pass, false);
});
