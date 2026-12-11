/** Jupiter's top-traded book, shaped as the lab snapshot. Not every mint on Solana. */

import { createServerFn } from "@tanstack/react-start";
import { cachedJson } from "@/lib/net-cache";
import { tokensOf, type SnapToken } from "@/lib/lab-universe";

const URL = "https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=100";

type Raw = {
  id?: string;
  symbol?: string;
  usdPrice?: number;
  stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number };
};

export const loadLabUniverse = createServerFn({ method: "GET" }).handler(async (): Promise<SnapToken[]> => {
  const got = await cachedJson(URL, 20_000);
  if (!got.ok || !Array.isArray(got.body)) return [];
  return tokensOf(
    (got.body as Raw[]).map((row) => {
      const buy = Number(row.stats24h?.buyVolume);
      const sell = Number(row.stats24h?.sellVolume);
      const vol = (Number.isFinite(buy) ? buy : 0) + (Number.isFinite(sell) ? sell : 0);
      const change = Number(row.stats24h?.priceChange);
      return {
        symbol: String(row.symbol || ""),
        mint: String(row.id || ""),
        price: Number(row.usdPrice) || 0,
        change24h: Number.isFinite(change) ? change : null,
        vol24h: vol > 0 ? vol : null,
      };
    }),
  );
});
