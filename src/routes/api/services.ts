import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { handleService } from "../../../services/senda-gateway/handler.mjs";

/** Private Senda service-to-service gateway. Not an execution or wallet-signing API. */
export const Route = createFileRoute("/api/services")({
  server: {
    handlers: {
      POST: ({ request }) => handleService(request, {
        env: process.env,
        queryFactory: async () => {
          const db = await getSql();
          return (text: string, params: unknown[]) => db.query(text, params);
        },
      }),
      GET: () => Response.json({ ok: false, code: "METHOD_NOT_ALLOWED" }, {
        status: 405, headers: { "cache-control": "no-store" },
      }),
    },
  },
});
