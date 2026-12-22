import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { createAppServer } from "./server.mjs";
import { modelStatus, unsupportedDollarFigures } from "./model-engine.mjs";

const TEST_KEY = "test-mock-key-not-a-secret";

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return "http://127.0.0.1:" + server.address().port;
}
const close = (server) => new Promise((resolve) => server.close(resolve));

async function chat(base, message, context = {}) {
  const res = await fetch(base + "/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, context }),
  });
  return { status: res.status, body: await res.json(), text: null };
}

function clearModelEnv() {
  delete process.env.SENDA_AGENT_AI_ENABLED;
  delete process.env.SENDA_AI_API_KEY;
  delete process.env.SENDA_AI_MODEL;
  delete process.env.SENDA_AI_BASE_URL;
}

test("no key: model reports not connected and the command router answers for real", async () => {
  clearModelEnv();
  process.env.SENDA_AGENT_AI_ENABLED = "true"; // enabled, but no key
  assert.equal(modelStatus().connected, false);
  assert.equal(modelStatus().keyConfigured, false);
  const server = createAppServer();
  const base = await listen(server);
  try {
    const status = await (await fetch(base + "/api/model")).json();
    assert.equal(status.state, "not_connected");
    assert.match(status.note, /not connected/i);
    assert.equal(JSON.stringify(status).includes("SENDA_AI_API_KEY="), false);

    const turn = await chat(base, "Show MCP tools for external agents");
    assert.equal(turn.status, 200);
    assert.equal(turn.body.engine, "command_router");
    assert.equal(turn.body.card.type, "mcp_catalog");
    assert.equal(turn.body.model.connected, false);

    const html = await (await fetch(base + "/")).text();
    assert.match(html, /modelStatusChip/);
    const js = await (await fetch(base + "/app.js")).text();
    assert.match(js, /AI model not connected/);
    assert.equal(js.includes("SENDA_AI_API_KEY"), false);
  } finally {
    await close(server);
    clearModelEnv();
  }
});

test("key present but enable flag off: still not connected", () => {
  clearModelEnv();
  process.env.SENDA_AI_API_KEY = TEST_KEY;
  assert.equal(modelStatus().connected, false);
  clearModelEnv();
});

test("mock provider: model calls MCP tools, uses tool prices, and never leaks the key", async () => {
  clearModelEnv();
  const seen = [];
  let snapshotPrice = null;
  const mock = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const body = JSON.parse(raw || "{}");
    seen.push({ auth: req.headers.authorization, url: req.url, body });
    res.setHeader("content-type", "application/json");
    const outputs = body.input.filter((x) => x && x.type === "function_call_output");
    if (!outputs.length) {
      res.end(JSON.stringify({ output: [{ type: "function_call", call_id: "call_1", name: "market_snapshot", arguments: JSON.stringify({ query: "SOL" }) }] }));
      return;
    }
    const snap = JSON.parse(outputs[0].output);
    snapshotPrice = snap.priceUsd;
    const historySeen = body.input.some((x) => x && x.role === "assistant" && /earlier/.test(x.content || ""));
    res.end(
      JSON.stringify({
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: "SOL is $" + snapshotPrice + " per the Senda market_snapshot tool." + (historySeen ? " (history kept)" : "") }],
          },
        ],
      }),
    );
  });
  const mockBase = await listen(mock);
  process.env.SENDA_AGENT_AI_ENABLED = "true";
  process.env.SENDA_AI_API_KEY = TEST_KEY;
  process.env.SENDA_AI_BASE_URL = mockBase;
  const server = createAppServer();
  const base = await listen(server);
  try {
    const status = await (await fetch(base + "/api/model")).json();
    assert.equal(status.connected, true);
    assert.equal(status.model, "gpt-4.1-mini");
    assert.equal(JSON.stringify(status).includes(TEST_KEY), false);

    const turn = await chat(base, "What is the SOL price right now?", { history: [{ role: "user", content: "hi" }, { role: "assistant", content: "earlier reply" }] });
    assert.equal(turn.status, 200);
    assert.equal(turn.body.engine, "model");
    assert.equal(turn.body.modelStatus, "ready");
    assert.equal(turn.body.toolCalls.length, 1);
    assert.equal(turn.body.toolCalls[0].name, "market_snapshot");
    if (snapshotPrice != null) assert.ok(turn.body.reply.includes("$" + snapshotPrice));
    assert.match(turn.body.reply, /history kept/);
    assert.equal(seen[0].auth, "Bearer " + TEST_KEY);
    assert.equal(seen[0].url, "/v1/responses");
    assert.equal(seen[0].body.model, "gpt-4.1-mini");
    assert.ok(seen[0].body.tools.some((t) => t.name === "paper_simulate_order"));
    assert.equal(seen[0].body.tools.some((t) => /sign|send_transaction/.test(t.name)), false);
    assert.equal(JSON.stringify(turn.body).includes(TEST_KEY), false);

    // Slash commands stay on the deterministic router even with the model connected.
    const slash = await chat(base, "/mcp");
    assert.equal(slash.body.engine, "command_router");
    assert.equal(slash.body.card.type, "mcp_catalog");
  } finally {
    await close(server);
    await close(mock);
    clearModelEnv();
  }
});

test("mock provider: invented prices are withheld, disallowed tools are refused, provider errors are honest", async () => {
  clearModelEnv();
  let mode = "invent";
  const toolOutputs = [];
  const mock = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const body = JSON.parse(raw || "{}");
    if (mode === "error") {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "boom" }));
      return;
    }
    res.setHeader("content-type", "application/json");
    const outputs = body.input.filter((x) => x && x.type === "function_call_output");
    if (mode === "disallowed" && !outputs.length) {
      res.end(JSON.stringify({ output: [{ type: "function_call", call_id: "c1", name: "usdc_pay_link", arguments: "{}" }] }));
      return;
    }
    if (mode === "disallowed") toolOutputs.push(outputs[0].output);
    const text = mode === "invent" ? "SOL is trading at $9,876.54 today." : "That tool is not available to me.";
    res.end(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text }] }] }));
  });
  const mockBase = await listen(mock);
  process.env.SENDA_AGENT_AI_ENABLED = "true";
  process.env.SENDA_AI_API_KEY = TEST_KEY;
  process.env.SENDA_AI_BASE_URL = mockBase;
  const server = createAppServer();
  const base = await listen(server);
  try {
    const invented = await chat(base, "Tell me the SOL price");
    assert.equal(invented.body.engine, "model");
    assert.equal(invented.body.modelStatus, "invalid");
    assert.match(invented.body.reply, /withheld/);
    assert.equal(invented.body.reply.includes("9,876.54"), false);

    mode = "disallowed";
    const dis = await chat(base, "Make a pay link");
    assert.equal(dis.body.toolCalls[0].ok, false);
    assert.match(toolOutputs[0], /not available/);

    mode = "error";
    const err = await chat(base, "Hello agent");
    assert.equal(err.body.modelStatus, "unavailable");
    assert.match(err.body.reply, /unavailable/);
    assert.equal(JSON.stringify(err.body).includes(TEST_KEY), false);
  } finally {
    await close(server);
    await close(mock);
    clearModelEnv();
  }
});

test("grounding guard accepts tool-backed and user-stated dollar figures", () => {
  const calls = [{ name: "market_snapshot", ok: true, data: { priceUsd: 123.456789, note: "cap $5,000" } }];
  assert.deepEqual(unsupportedDollarFigures("SOL is $123.46 and you asked about $250.", calls, ["quote $250 SOL"]), []);
  assert.deepEqual(unsupportedDollarFigures("Cap is $5,000.", calls, []), []);
  assert.deepEqual(unsupportedDollarFigures("SOL is $200.", calls, []), ["$200"]);
});
