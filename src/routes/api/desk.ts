import { createFileRoute } from "@tanstack/react-router";
import { cachedJson } from "@/lib/net-cache";
import { SENDA_MODELS } from "@/lib/model-lane";

type Trend = { id: string; symbol: string; name: string; price: number; change: number; icon: string; mcap: number };

async function trending(): Promise<Trend[]> {
  const urls = [
    "https://lite-api.jup.ag/tokens/v2/toptrending/24h?limit=24",
    "https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=24",
  ];
  for (const url of urls) {
    try {
      const r = await cachedJson(url, 20_000);
      if (!r.ok || !Array.isArray(r.body)) continue;
      const rows: Trend[] = [];
      for (const raw of r.body) {
        const row = raw as { id?: string; symbol?: string; name?: string; icon?: string; usdPrice?: number; mcap?: number; stats24h?: { priceChange?: number } };
        const price = Number(row.usdPrice) || 0;
        const change = Number(row.stats24h?.priceChange) || 0;
        if (!row.id || !row.symbol || !(price > 0)) continue;
        if (row.symbol.length < 2 || row.symbol.length > 10) continue;
        if (Math.abs(change) > 80) continue;
        rows.push({
          id: row.id,
          symbol: row.symbol,
          name: row.name || row.symbol,
          price,
          change,
          icon: row.icon || "",
          mcap: Number(row.mcap) || 0,
        });
        if (rows.length === 16) break;
      }
      if (rows.length) return rows;
    } catch {
      /* the next book */
    }
  }
  return [];
}

export const Route = createFileRoute("/api/desk")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const op = new URL(request.url).searchParams.get("op") || "trending";
        if (op === "models") {
          return Response.json({
            signs: false,
            models: SENDA_MODELS.map((row) => ({ id: row.id, name: row.name, usd: row.usd, line: row.line })),
          });
        }
        if (op === "trending") {
          const rows = await trending();
          return Response.json({ signs: false, rows });
        }
        return Response.json({ error: "Use op=trending or op=models.", signs: false }, { status: 400 });
      },
    },
  },
});
