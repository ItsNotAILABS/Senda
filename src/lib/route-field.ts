/** The field the quote searches. Counts come from the live catalogs. A name that did not answer is not counted. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fetchQuote, USDC } from "@/lib/jup-exec";
import { quoteRaydium } from "@/lib/raydium";

const OO = ["eth", "bsc", "polygon", "avax", "arbitrum", "base", "optimism", "fantom", "linea", "scroll", "zksync", "mantle", "cronos"] as const;

type Field = {
  protocols: number;
  chains: number;
  jupiter: number;
  bridges: number;
  exchanges: number;
  openOcean: number;
  sample: string[];
  missed: string[];
};

let cached: { at: number; field: Field } | null = null;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Senda" }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function readField(): Promise<Field> {
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.field;
  const names = new Set<string>();
  const missed: string[] = [];
  let jupiter = 0;
  let bridges = 0;
  let exchanges = 0;
  let openOcean = 0;
  let chains = 0;
  try {
    const body = (await getJson("https://lite-api.jup.ag/swap/v1/program-id-to-label")) as Record<string, string>;
    for (const label of Object.values(body)) if (label) names.add(label);
    jupiter = Object.keys(body).length;
  } catch {
    missed.push("Jupiter");
  }
  try {
    const body = (await getJson("https://li.quest/v1/tools")) as { bridges?: { name?: string }[]; exchanges?: { name?: string }[] };
    for (const row of body.bridges || []) if (row.name) names.add(row.name);
    for (const row of body.exchanges || []) if (row.name) names.add(row.name);
    bridges = body.bridges?.length || 0;
    exchanges = body.exchanges?.length || 0;
  } catch {
    missed.push("LI.FI");
  }
  try {
    const body = (await getJson("https://li.quest/v1/chains")) as { chains?: unknown[] };
    chains = body.chains?.length || 0;
  } catch {
    missed.push("LI.FI chains");
  }
  const oo = new Set<string>();
  await Promise.all(
    OO.map(async (chain) => {
      try {
        const body = (await getJson(`https://open-api.openocean.finance/v4/${chain}/dexList`)) as { data?: { name?: string }[] };
        for (const row of body.data || []) if (row.name) oo.add(row.name);
      } catch {
        /* one chain missing does not drop the rest */
      }
    }),
  );
  if (oo.size === 0) missed.push("OpenOcean");
  else for (const name of oo) names.add(name);
  openOcean = oo.size;
  const field: Field = {
    protocols: names.size,
    chains,
    jupiter,
    bridges,
    exchanges,
    openOcean,
    sample: [...names].slice(0, 8),
    missed,
  };
  cached = { at: Date.now(), field };
  return field;
}

export const routeField = createServerFn({ method: "GET" }).handler(async () => readField());

export const routeFor = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ mint: z.string().min(32).max(48), usd: z.number().positive().max(5000), side: z.enum(["buy", "sell"]) }).parse(input))
  .handler(async ({ data }) => {
    const amount = Math.max(1, Math.round(data.usd * 1e6));
    const inputMint = data.side === "buy" ? USDC : data.mint;
    const outputMint = data.side === "buy" ? data.mint : USDC;
    const [field, jup, ray] = await Promise.all([
      readField().catch(() => null),
      fetchQuote(data.mint, data.usd, data.side).catch(() => ({ error: "Jupiter did not answer." })),
      quoteRaydium({ inputMint, outputMint, amount }).catch(() => ({ ok: false as const, reason: "Raydium did not answer." })),
    ]);
    const routes: { venue: string; outAmount: string; hops: string[] }[] = [];
    if (jup && "outAmount" in jup && jup.outAmount) routes.push({ venue: "Jupiter", outAmount: String(jup.outAmount), hops: jup.route });
    if (ray.ok && ray.outAmount) routes.push({ venue: "Raydium", outAmount: ray.outAmount, hops: [ray.venue] });
    routes.sort((a, b) => {
      try {
        return BigInt(a.outAmount) > BigInt(b.outAmount) ? -1 : 1;
      } catch {
        return 0;
      }
    });
    return {
      protocols: field?.protocols ?? 0,
      chains: field?.chains ?? 0,
      missed: field?.missed ?? [],
      best: routes[0] ?? null,
      routes: routes.map((row) => ({ venue: row.venue, hops: row.hops })),
    };
  });
