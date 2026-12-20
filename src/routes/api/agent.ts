import { createFileRoute } from "@tanstack/react-router";
import { HarnessError, harnessCall } from "@/lib/agent-harness.server";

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
  endpoint: "/api/agent",
  mcp: "/api/mcp",
  auth: "Authorization: Bearer <harness_token>",
  open: "Do not call open_harness yourself. The person gets the token in Settings and pastes the brief. Send that bearer. A 401 means they rotated it.",
};

function bearer(request: Request): string {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(\S+)/i);
  return match?.[1] || "";
}

export const Route = createFileRoute("/api/agent")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      GET: async () => json(DOOR),
      POST: async ({ request }) => {
        let body: { method?: unknown; params?: unknown; token?: unknown } = {};
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return json({ error: "Send JSON." }, 400);
        }
        const method = typeof body.method === "string" ? body.method : "";
        const token = bearer(request) || (typeof body.token === "string" ? body.token : "");
        const params = body.params && typeof body.params === "object" && !Array.isArray(body.params) ? (body.params as Record<string, unknown>) : {};
        try {
          const result = await harnessCall(method, token, params);
          return json({ result });
        } catch (error) {
          const status = error instanceof HarnessError ? error.status : 500;
          const message = error instanceof Error ? error.message : "The harness did not answer.";
          return json({ error: message }, status);
        }
      },
    },
  },
});
