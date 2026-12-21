import { createFileRoute } from "@tanstack/react-router";
import { scan, scanCatalog } from "@/lib/senda-scan";

/** SendaScan. Chain reads this desk does itself. Not Solscan. */
export const Route = createFileRoute("/api/sendascan")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json(await scanCatalog(), { headers: { "cache-control": "no-store" } });
        } catch (error) {
          return Response.json({ ok: false, error: error instanceof Error ? error.message : "SendaScan did not answer." }, { status: 500 });
        }
      },
      POST: async ({ request }) => {
        let body: { service?: string; address?: string; mint?: string; signature?: string; slot?: number };
        try {
          body = (await request.json()) as { service?: string; address?: string; mint?: string; signature?: string; slot?: number };
        } catch {
          return Response.json({ ok: false, error: "Bad request." }, { status: 400 });
        }
        try {
          const out = await scan(String(body.service || ""), body);
          return Response.json(out, { status: out && (out as { ok?: boolean }).ok === false ? 400 : 200, headers: { "cache-control": "no-store" } });
        } catch (error) {
          return Response.json({ ok: false, error: error instanceof Error ? error.message : "The chain did not answer." }, { status: 400 });
        }
      },
    },
  },
});
