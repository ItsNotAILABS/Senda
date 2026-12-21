#!/usr/bin/env node
/** Talk to a running Senda. Queues only. Does not sign and does not hold a key. */

const base = (process.env.SENDA_URL || "http://127.0.0.1:8080").replace(/\/$/, "");
const args = process.argv.slice(2);
const cmd = args[0] || "help";

function flag(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] || "" : "";
}

async function get(path) {
  const res = await fetch(base + path);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Senda answered ${res.status}`);
  return body;
}

async function post(path, body, token) {
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok && !json.result) throw new Error(json.error?.message || json.error || `Senda answered ${res.status}`);
  return json;
}

function help() {
  console.log(`Senda CLI. The wallet still signs.

  SENDA_URL   default http://127.0.0.1:8080

  node cli/senda.mjs desk trending
  node cli/senda.mjs desk models
  node cli/senda.mjs api '{"universe":"phantom","op":"pay","to":"<address>","usd":1}'
  node cli/senda.mjs mcp tools
  node cli/senda.mjs mcp call desk --token <harness token>
  node cli/senda.mjs mcp call rails --token <harness token>
  node cli/senda.mjs mcp call quote --token <token> --json '{"symbol":"SOL","usd":5,"side":"buy"}'

A harness token is not a wallet key. Open Harness in the app and copy it.
rails reads the cash-out book. It does not send. World is a different desk.`);
}

async function main() {
  if (cmd === "help" || cmd === "--help" || cmd === "-h") {
    help();
    return;
  }
  if (cmd === "desk") {
    const op = args[1] === "models" ? "models" : "trending";
    console.log(JSON.stringify(await get(`/api/desk?op=${op}`), null, 2));
    return;
  }
  if (cmd === "api") {
    const raw = args[1];
    if (!raw) throw new Error("Pass one JSON object, the universe and the op.");
    console.log(JSON.stringify(await post("/api/senda", JSON.parse(raw)), null, 2));
    return;
  }
  if (cmd === "mcp") {
    const sub = args[1];
    if (sub === "tools") {
      const body = await post("/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
      const tools = body.result?.tools || [];
      for (const tool of tools) console.log(`${tool.name}  ${tool.description}`);
      return;
    }
    if (sub === "call") {
      const name = args[2];
      if (!name) throw new Error("Name the tool. mcp tools lists them.");
      const token = flag("--token");
      const raw = flag("--json") || "{}";
      const body = await post(
        "/api/mcp",
        { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: JSON.parse(raw) } },
        token,
      );
      console.log(JSON.stringify(body.result ?? body.error, null, 2));
      return;
    }
  }
  throw new Error("Unknown command. Run with no arguments for help.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "The CLI stopped.");
  process.exit(1);
});
