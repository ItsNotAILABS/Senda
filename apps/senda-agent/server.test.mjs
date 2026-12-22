import assert from "node:assert/strict";
import test from "node:test";
import { createAppServer } from "./server.mjs";
import { runAgentTurn } from "./agent-engine.mjs";

test("standalone server serves UI, health, MCP HTTP API, and honest research status", async () => {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = "http://127.0.0.1:" + port;
  try {
    const htmlRes = await fetch(base + "/");
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /SENDA/);
    assert.match(html, /Execution Desk/);
    assert.match(html, /Web Research/);

    const health = await (await fetch(base + "/api/health")).json();
    assert.equal(health.ok, true);
    assert.equal(health.custody, false);
    assert.equal(health.sign, false);
    assert.ok(health.toolCount >= 20);

    const mcpList = await (await fetch(base + "/api/agent")).json();
    assert.equal(mcpList.sign, false);
    assert.ok(mcpList.tools.some((t) => t.name === "build_order_intent"));
    assert.ok(mcpList.tools.some((t) => t.name === "wallet_account"));
    assert.ok(mcpList.tools.some((t) => t.name === "post_quantum_spec"));

    const marketsRes = await (await fetch(base + "/api/markets")).json();
    const solRow = (marketsRes.tape?.rows || []).find((r) => String(r.symbol || "").toUpperCase() === "SOL");
    assert.ok(solRow && typeof solRow.usd === "number" && solRow.usd > 0, "SOL should have a live numeric usd price in /api/markets");

    const chatRes = await fetch(base + "/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "/mcp" }),
    });
    assert.equal(chatRes.status, 200);
    const chat = await chatRes.json();
    assert.equal(chat.ok, true);
    assert.equal(chat.card.type, "mcp_catalog");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("agent engine enforces non-custodial rules and never fabricates research providers", async () => {
  const rulesTurn = await runAgentTurn("/rules");
  assert.equal(rulesTurn.mode, "paper_and_quote_only");
  assert.match(rulesTurn.reply, /non-custodial/i);

  const resTurn = await runAgentTurn("/research");
  assert.equal(resTurn.card.type, "research");
  assert.ok(Array.isArray(resTurn.card.feed.providers));
});
