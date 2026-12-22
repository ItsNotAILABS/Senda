import { createFileRoute } from "@tanstack/react-router";
import { listGames, postGame } from "@/lib/harbor.server";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "access-control-allow-origin": "*" } });
}

export const Route = createFileRoute("/api/harbor")({
  server: {
    handlers: {
      GET: async () => json({ games: await listGames() }),
      POST: async ({ request }) => {
        let body: { title?: unknown; line?: unknown; href?: unknown; price?: unknown; usd?: unknown } = {};
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return json({ error: "Send JSON." }, 400);
        }
        try {
          const saved = await postGame({
            title: typeof body.title === "string" ? body.title : "",
            line: typeof body.line === "string" ? body.line : "",
            href: typeof body.href === "string" ? body.href : "",
            price: body.price,
            usd: body.usd,
          });
          return json(saved);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "The game was not added." }, 400);
        }
      },
    },
  },
});
