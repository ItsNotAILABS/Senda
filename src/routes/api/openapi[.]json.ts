import { createFileRoute } from "@tanstack/react-router";

const BODY = {
  openapi: "3.1.0",
  info: { title: "Senda", version: "1", description: "An outside agent queues. The person signs. The token is not a wallet key." },
  paths: {
    "/api/mcp": { get: { summary: "The MCP door, as JSON." }, post: { summary: "JSON-RPC. initialize, tools/list, tools/call." } },
    "/api/agent": { get: { summary: "The agent door, as JSON." }, post: { summary: "method and params. Same tools. Same token." } },
  },
};

export const Route = createFileRoute("/api/openapi.json")({
  server: {
    handlers: {
      GET: async () => Response.json(BODY, { headers: { "access-control-allow-origin": "*" } }),
    },
  },
});
