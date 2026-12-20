import { createFileRoute } from "@tanstack/react-router";
import { HarnessError, MCP_TOOLS, harnessCall } from "@/lib/agent-harness.server";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
  "access-control-max-age": "86400",
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS });
}

const DOOR = {
  name: "senda",
  protocol: "mcp",
  protocolVersion: "2025-03-26",
  endpoint: "/api/mcp",
  agent: "/api/agent",
  auth: "Authorization: Bearer <harness_token>",
  open: "Do not call open_harness if a person pasted a bearer. Use that token. If you have no token, stop and tell them: Settings, Agent token, Get the token, Copy for your agent. A token you open yourself is not the one on their phone.",
};

function bearer(request: Request): string {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(\S+)/i);
  return match?.[1] || "";
}

type Rpc = { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> };

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async () => json(DOOR),
      POST: async ({ request }) => {
        let body: Rpc = {};
        try {
          body = (await request.json()) as Rpc;
        } catch {
          return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Send JSON." } }, 400);
        }
        const id = body.id ?? null;
        const method = body.method || "";
        if (method === "initialize") {
          return json({
            jsonrpc: "2.0",
            id,
            result: {
              protocolVersion: "2025-03-26",
              capabilities: { tools: {} },
              serverInfo: { name: "senda", version: "1" },
              instructions: "If a bearer was pasted, send it as Authorization: Bearer and do not call open_harness. If you have no token, stop and tell the person to open Settings, Agent token, and paste the brief. Then desk. If missions is 0, stop. Then list_missions, quote, and queue_trade only when take is true. tray_cards are cards. You do not sign. A 401 means they rotated it. Ask for a new paste.",
            },
          });
        }
        if (method === "notifications/initialized") {
          return new Response(null, { status: 202, headers: CORS });
        }
        if (method === "tools/list") {
          return json({ jsonrpc: "2.0", id, result: { tools: MCP_TOOLS } });
        }
        if (method === "tools/call") {
          const name = String(body.params?.name || "");
          const args = body.params?.arguments;
          const params = args && typeof args === "object" && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
          try {
            const result = await harnessCall(name, bearer(request), params);
            const structured = result && typeof result === "object" ? result : { result };
            return json({
              jsonrpc: "2.0",
              id,
              result: { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: structured, isError: false },
            });
          } catch (error) {
            const message = error instanceof Error ? error.message : "The harness did not answer.";
            const status = error instanceof HarnessError ? error.status : 500;
            return json({ jsonrpc: "2.0", id, error: { code: status === 401 ? -32001 : -32000, message } }, status);
          }
        }
        return json({ jsonrpc: "2.0", id, error: { code: -32601, message: "That MCP call does not exist." } }, 404);
      },
    },
  },
});
