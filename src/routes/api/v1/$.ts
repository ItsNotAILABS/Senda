import { createFileRoute } from "@tanstack/react-router";
import { SOLANA_OPS, opByPath } from "@/lib/api-catalog";
import { solanaService } from "@/lib/solana-services";

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const path = new URL(request.url).pathname.replace(/\/$/, "") || "/api/v1";
        if (path === "/api/v1") {
          return Response.json({ service: "senda", version: "1", signs: false, ops: SOLANA_OPS });
        }
        const op = opByPath(path);
        if (!op) return Response.json({ error: "That service is not on this node." }, { status: 404 });
        const url = new URL(request.url);
        const bag: Record<string, string> = {};
        url.searchParams.forEach((value, key) => {
          bag[key] = value;
        });
        try {
          const body = await solanaService(op.id, bag);
          return Response.json({ service: "senda", op: op.id, ...body });
        } catch (error) {
          const message = error instanceof Error ? error.message : "The node did not answer.";
          const retry = message === "retry";
          return Response.json({ error: retry ? "retry" : message, op: op.id }, { status: retry ? 429 : 400 });
        }
      },
      POST: async ({ request }) => {
        const path = new URL(request.url).pathname.replace(/\/$/, "");
        const op = opByPath(path);
        if (!op) return Response.json({ error: "That action is not on this node." }, { status: 404 });
        let json: Record<string, unknown> = {};
        try {
          json = (await request.json()) as Record<string, unknown>;
        } catch {
          json = {};
        }
        const url = new URL(request.url);
        const bag: Record<string, string> = {};
        url.searchParams.forEach((value, key) => {
          bag[key] = value;
        });
        for (const [key, value] of Object.entries(json)) {
          if (value != null && value !== "") bag[key] = typeof value === "string" ? value : String(value);
        }
        try {
          const body = await solanaService(op.id, bag);
          return Response.json({ service: "senda", op: op.id, ...body });
        } catch (error) {
          const message = error instanceof Error ? error.message : "The action did not build.";
          return Response.json({ error: message, op: op.id }, { status: 400 });
        }
      },
    },
  },
});
