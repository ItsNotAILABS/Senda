/** Jupiter's books and the three majors, fetched together in Go and cleaned in Python. */

import { goBin, pyJson, runHost } from "@/lib/host-engine";
import { hostJson } from "@/lib/host-io";
import type { LiveCoin, WideRow } from "@/lib/coin-tape";

export type Majors = Record<string, { usd?: number; usd_24h_change?: number }>;

const GETS = [
  { name: "coins", url: "https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=100" },
  { name: "Jupiter", url: "https://lite-api.jup.ag/tokens/v2/toptraded/24h?limit=50" },
  { name: "Trending", url: "https://lite-api.jup.ag/tokens/v2/toptrending/24h?limit=40" },
  { name: "Organic", url: "https://lite-api.jup.ag/tokens/v2/toporganicscore/24h?limit=40" },
  { name: "majors", url: "https://api.coingecko.com/api/v3/simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true" },
];

let box: { at: number; coins: LiveCoin[]; wide: WideRow[]; majors: Majors } | null = null;

export async function pullMarket(): Promise<{ coins: LiveCoin[]; wide: WideRow[]; majors: Majors }> {
  if (box && Date.now() - box.at < 12_000) return box;
  const pulled = await Promise.all(GETS.map((get) => hostJson(get.url, 12_000)));
  if (pulled.some((row) => row?.ok)) {
    const books = GETS.map((get, i) => ({ name: get.name, body: pulled[i]?.body })).filter((book) => book.body != null);
    const body = (await pyJson("senda_market", JSON.stringify({ books }))) as { ok?: boolean; coins?: LiveCoin[]; wide?: WideRow[]; majors?: Majors; error?: string };
    if (body.ok && (body.coins?.length || body.wide?.length || body.majors)) {
      const next = { at: Date.now(), coins: body.coins || [], wide: body.wide || [], majors: body.majors || {} };
      if (next.coins.length || next.wide.length) box = next;
      return next;
    }
  }
  const bin = await goBin("sendamarket", "senda-market");
  const fetched = await runHost(bin, [], JSON.stringify({ gets: GETS }), undefined, 10000);
  const body = (await pyJson("senda_market", fetched)) as { ok?: boolean; coins?: LiveCoin[]; wide?: WideRow[]; majors?: Majors; error?: string };
  if (!body.ok) throw new Error(body.error || "The tape did not come back.");
  const next = { at: Date.now(), coins: body.coins || [], wide: body.wide || [], majors: body.majors || {} };
  if (next.coins.length || next.wide.length) box = next;
  return next;
}
