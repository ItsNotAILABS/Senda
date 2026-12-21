import { createFileRoute } from "@tanstack/react-router";

const BODY = {
  openapi: "3.1.0",
  info: { title: "Senda", version: "1", description: "An outside agent queues. The person signs. The token is not a wallet key." },
  paths: {
    "/api/desk": { get: { summary: "op=trending is the tape. op=models is the price of a turn. Neither signs." } },
    "/api/rails": { get: { summary: "The cash-out book. It does not send. World is not this list." } },
    "/api/mcp": { get: { summary: "The MCP door, as JSON." }, post: { summary: "JSON-RPC. initialize, tools/list, tools/call." } },
    "/api/agent": { get: { summary: "The agent door, as JSON." }, post: { summary: "method and params. Same tools. Same token." } },
  },
};

export const Route = createFileRoute("/api/openapi")({
  server: {
    handlers: {
      GET: async () => Response.json(BODY, { headers: { "access-control-allow-origin": "*" } }),
    },
  },
});
