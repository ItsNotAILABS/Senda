import { createFileRoute } from "@tanstack/react-router";
import { SENDA_API, sendaCall } from "@/lib/senda-api.server";

export const Route = createFileRoute("/api/senda")({
  server: {
    handlers: {
      GET: async () => Response.json(SENDA_API),
      POST: async ({ request }) => {
        let body: Parameters<typeof sendaCall>[0] = {};
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Send JSON.", signs: false }, { status: 400 });
        }
        try {
          const result = await sendaCall(body);
          return Response.json(result.body, { status: result.status });
        } catch (error) {
          const message = error instanceof Error ? error.message : "The door did not answer.";
          return Response.json({ error: message, signs: false }, { status: 400 });
        }
      },
    },
  },
});
