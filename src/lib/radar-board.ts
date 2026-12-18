/** The screener. It ranks the priced tape. It does not invent a wallet history. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { loadTape } from "@/lib/world-book";
import { screenTape, pageTape, type RadarBoard, type RadarHit, type ScreenLens, type ScreenSort } from "@/lib/radar-screen";

export type { RadarBoard, RadarHit, ScreenLens, ScreenSort };
export { screenTape, pageTape };

const SOL = "So11111111111111111111111111111111111111112";

export const radarBoard = createServerFn({ method: "GET" }).handler(async () => screenTape(await loadTape()));

export const radarPage = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        q: z.string().max(32).optional(),
        lens: z.enum(["all", "up", "down", "volume", "holders"]).optional(),
        sort: z.enum(["change", "volume", "liquidity", "holders", "mcap", "traders", "price"]).optional(),
        page: z.number().int().min(0).max(500).optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => pageTape(await loadTape(), data));

export const priceHeld = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ mints: z.array(z.string().min(32).max(44)).max(40) }).parse(input))
  .handler(async ({ data }) => {
    const tape = await loadTape();
    const want = new Set(data.mints);
    want.add(SOL);
    const out: { mint: string; symbol: string; price: number; change: number | null }[] = [];
    for (const row of tape) {
      if (!want.has(row.id) || !(row.price && row.price > 0)) continue;
      out.push({ mint: row.id, symbol: row.symbol, price: row.price, change: row.change });
      want.delete(row.id);
    }
    return out;
  });
