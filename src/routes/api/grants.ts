import { createFileRoute } from "@tanstack/react-router";
import { check, file, list, revoke } from "@/lib/grant-service";

export const Route = createFileRoute("/api/grants")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { method?: unknown; subject?: unknown; scope?: unknown; usd?: unknown; signature?: unknown } = {};
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Send JSON." }, { status: 400 });
        }
        const method = typeof body.method === "string" ? body.method : "check";
        const subject = typeof body.subject === "string" ? body.subject.trim() : "";
        const scope = typeof body.scope === "string" ? body.scope.trim() : "";
        const usd = typeof body.usd === "number" ? body.usd : Number(body.usd);
        const signature = typeof body.signature === "string" ? body.signature.trim() : "";
        try {
          if (method === "list") return Response.json({ result: await list(subject) });
          if (method === "file") return Response.json({ result: await file(signature, subject) });
          if (method === "revoke") return Response.json({ result: await revoke(signature) });
          if (!/^[a-z][a-z0-9-]{0,24}$/.test(scope)) return Response.json({ error: "Name the scope." }, { status: 400 });
          return Response.json({ result: await check(subject, scope, Number.isFinite(usd) ? usd : 0) });
        } catch (error) {
          const message = error instanceof Error ? error.message : "The grant service did not answer.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
