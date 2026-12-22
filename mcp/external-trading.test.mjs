import assert from "node:assert/strict";
import test from "node:test";
import { TOOLS, callTool, handleAgentHttp, buildOrderIntent, paperSimulateOrder } from "./tools.mjs";

test("MCP exposes the 5 external-agent trading, wallet, and research tools", async () => {
  const names = new Set(TOOLS.map((t) => t.name));
  for (const required of [
    "market_snapshot",
    "wallet_account",
    "build_order_intent",
    "paper_simulate_order",
    "research_status",
  ]) {
    assert.ok(names.has(required), "missing tool " + required);
  }
  const listed = JSON.parse((await handleAgentHttp("GET")).body);
  assert.equal(listed.sign, false);
  assert.equal(listed.tools.length, TOOLS.length);
});

test("build_order_intent creates an unsigned intent with 2 bps fee and refuses secrets", async () => {
  await assert.rejects(
    () => buildOrderIntent({ symbol: "SOL", usd: 100, privateKey: "never" }),
    /never accepts private keys/,
  );
  await assert.rejects(() => buildOrderIntent({ symbol: "SOL", usd: 5001, skipQuote: true }), /5000/);

  const intent = await buildOrderIntent({
    symbol: "SOL",
    side: "buy",
    usd: 250,
    mode: "quote_only",
    skipQuote: true,
  });
  assert.equal(intent.schema, "senda.order-intent.v1");
  assert.match(intent.intentId, /^senda_intent_[0-9a-f]{16}$/);
  assert.equal(intent.signed, false);
  assert.equal(intent.custody, false);
  assert.equal(intent.requiresWalletSignature, true);
  assert.equal(intent.agentFeeBps, 2);
  assert.equal(intent.agentFeeUsd, 0.05);
  assert.equal(intent.venue, "jupiter");
  assert.ok(intent.walletHandoff.url.startsWith("https://jup.ag/swap/"));
});

test("paper_simulate_order computes deterministic fill, fee, and R:R with zero signing", async () => {
  const fill = await paperSimulateOrder({
    symbol: "SOL",
    side: "buy",
    usd: 500,
    stopLossPct: 2,
    takeProfitPct: 6,
    referencePrice: 100,
  });
  assert.equal(fill.schema, "senda.paper-fill.v1");
  assert.equal(fill.mode, "paper");
  assert.equal(fill.signed, false);
  assert.equal(fill.custody, false);
  assert.equal(fill.feeUsd, 0.1);
  assert.equal(fill.risk.stopPriceUsd, 98);
  assert.equal(fill.risk.targetPriceUsd, 106);
  assert.equal(fill.risk.maxLossUsd, 10);
  assert.equal(fill.risk.targetGainUsd, 30);
  assert.equal(fill.risk.rewardToRisk, 3);
});

test("research_status honestly reports provider configuration without leaking secrets", async () => {
  const status = await callTool("research_status");
  assert.equal(status.schema, "senda.research-status.v1");
  assert.equal(status.providers.length, 3);
  const tape = status.providers.find((p) => p.id === "public_market_tape");
  assert.equal(tape.status, "available");
  const raw = JSON.stringify(status);
  assert.equal(raw.includes("Bearer"), false);
});

test("market_snapshot resolves SOL, OPENAI, and ETH without throwing on EVM rows that have no token field", async () => {
  const book = await callTool("markets");
  assert.ok(book.evm.length > 0);
  assert.ok(book.evm.every((r) => r.token === undefined), "expected EVM book rows to omit token");

  const sol = await callTool("market_snapshot", { query: "SOL" });
  assert.equal(sol.found, true);
  assert.equal(sol.kind, "solana");
  assert.equal(sol.symbol, "SOL");
  assert.equal(typeof sol.priceUsd, "number", "SOL market_snapshot should return numeric priceUsd");
  assert.ok(sol.priceUsd > 0, "SOL priceUsd should be > 0");

  const openai = await callTool("market_snapshot", { query: "OPENAI" });
  assert.equal(openai.found, true);
  assert.equal(openai.symbol, "OPENAI");
  assert.equal(typeof openai.priceUsd, "number", "OPENAI market_snapshot should return numeric priceUsd");
  assert.ok(openai.priceUsd > 0, "OPENAI priceUsd should be > 0");

  const eth = await callTool("market_snapshot", { query: "ETH" });
  assert.equal(eth.found, true);
  assert.equal(eth.kind, "evm");
  assert.equal(eth.tape, "ETH");
  assert.equal(typeof eth.priceUsd, "number", "ETH market_snapshot should return numeric priceUsd");
  assert.ok(eth.priceUsd > 0, "ETH priceUsd should be > 0");

  for (const q of ["sol", "openai", "eth"]) {
    const res = await handleAgentHttp("POST", JSON.stringify({ name: "market_snapshot", arguments: { query: q } }));
    assert.equal(res.status, 200, q + " snapshot should not fail");
    assert.equal(JSON.parse(res.body).ok, true);
  }
});
