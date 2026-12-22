import { createFileRoute } from "@tanstack/react-router";
import { hostJson } from "@/lib/host-io";
import { jupAuthHeaders } from "@/lib/jup-key";

const HOSTS = new Set([
  "lite-api.jup.ag",
  "api.jup.ag",
  "quote-api.jup.ag",
  "tokens.jup.ag",
  "datapi.jup.ag",
  "api.coingecko.com",
  "api.dexscreener.com",
  "api.frankfurter.app",
  "api.marinade.finance",
  "dln.debridge.finance",
]);

function allowed(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/read")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: { url?: unknown; ttl?: unknown };
        try {
          body = (await request.json()) as { url?: unknown; ttl?: unknown };
        } catch {
          return Response.json({ ok: false, status: 400, body: null }, { status: 400 });
        }
        const url = typeof body.url === "string" ? body.url : "";
        if (!allowed(url)) return Response.json({ ok: false, status: 400, body: null }, { status: 400 });
        const ttl = Math.max(500, Math.min(60_000, Number(body.ttl) || 12_000));
        const via = await hostJson(url, ttl, { accept: "application/json", ...jupAuthHeaders(url) });
        if (!via) return Response.json({ ok: false, status: 502, body: null }, { status: 502 });
        return Response.json({ ok: via.ok, status: via.status, body: via.body });
      },
    },
  },
});
