/** Play-money Manifold and Limitless on Base. Public reads. This wallet does not sign either. */

import { createServerFn } from "@tanstack/react-start";

export type FieldRow = { id: string; symbol: string; name: string; price: number; href: string };

async function read(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "Senda/1.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function prob(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n < 1 ? n : 0;
}

export const fieldBooks = createServerFn({ method: "GET" }).handler(async (): Promise<{ manifold: FieldRow[]; limitless: FieldRow[] }> => {
  const [mani, lim] = await Promise.all([
    Promise.all(
      ["will", "bitcoin", "election"].map((term) =>
        read(`https://api.manifold.markets/v0/search-markets?term=${term}&limit=40&filter=open&sort=liquidity`).catch(() => []),
      ),
    ),
    read("https://api.limitless.exchange/markets/active?limit=80").catch(() => ({})),
  ]);
  const manifold: FieldRow[] = [];
  const seen = new Set<string>();
  for (const page of mani) {
    if (!Array.isArray(page)) continue;
    for (const raw of page) {
      if (!raw || typeof raw !== "object") continue;
      const row = raw as { id?: unknown; question?: unknown; probability?: unknown; url?: unknown };
      const id = String(row.id ?? "");
      const price = prob(row.probability);
      const name = String(row.question ?? "").trim();
      if (!id || !name || !price || seen.has(id)) continue;
      seen.add(id);
      manifold.push({ id, symbol: "Play", name, price, href: String(row.url || `https://manifold.markets/market/${id}`) });
    }
  }
  const limitless: FieldRow[] = [];
  const data = (lim as { data?: unknown[] }).data;
  if (Array.isArray(data)) {
    for (const raw of data) {
      if (!raw || typeof raw !== "object") continue;
      const row = raw as { id?: unknown; title?: unknown; slug?: unknown; prices?: unknown; status?: unknown };
      if (String(row.status || "") === "RESOLVED") continue;
      const prices = Array.isArray(row.prices) ? row.prices : [];
      const price = prob(prices[0]);
      const slug = String(row.slug ?? "");
      const name = String(row.title ?? "").trim();
      if (!name || !price || !slug) continue;
      limitless.push({
        id: String(row.id ?? slug),
        symbol: "Base",
        name,
        price,
        href: `https://limitless.exchange/markets/${slug}`,
      });
    }
  }
  return { manifold, limitless };
});
