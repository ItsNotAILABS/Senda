/**
 * CoinGecko Analyst key, server only. Measured 2026-12-12 against the public API:
 * 500 requests a minute, 500,000 calls this month, plan name "Other", access through 31 Dec 2026.
 * The public API answered /onchain/.../info with 401 and answered OHLC, markets, and
 * token-by-mint prices with 429. Those four are the gain. New pools still answer on the
 * public API until it rate-limits. A dead key (401/403) stops being sent. The public URL is the fallback.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cachedJson } from "@/lib/net-cache";
import { pullMarket } from "@/lib/market-engine";

let keyMemo = "";
let proOff = false;

async function analystKey(): Promise<string> {
  const fromEnv = process.env.COINGECKO_API_KEY?.trim() || "";
  if (fromEnv) return fromEnv;
  if (keyMemo) return keyMemo;
  if (typeof window !== "undefined") return "";
  try {
    const { readFileSync } = await import("node:fs");
    const raw = JSON.parse(readFileSync("data/coingecko-key.json", "utf8")) as { key?: string };
    keyMemo = String(raw.key || "").trim();
  } catch {
    keyMemo = "";
  }
  return keyMemo;
}

export async function geckoGet(path: string, ttlMs = 20_000): Promise<{ ok: boolean; status: number; body: unknown; lane: "analyst" | "public" }> {
  const key = proOff ? "" : await analystKey();
  if (key) {
    const pro = await cachedJson(`https://pro-api.coingecko.com/api/v3${path}`, ttlMs, {
      headers: { accept: "application/json", "x-cg-pro-api-key": key },
    }).catch(() => null);
    if (pro?.ok) return { ok: true, status: pro.status, body: pro.body, lane: "analyst" };
    if (pro && (pro.status === 401 || pro.status === 403)) proOff = true;
  }
  const pub = await cachedJson(`https://api.coingecko.com/api/v3${path}`, ttlMs, {
    headers: { accept: "application/json" },
  }).catch(() => null);
  return { ok: !!pub?.ok, status: pub?.status ?? 0, body: pub?.body ?? {}, lane: "public" };
}

/** SOL, BTC, ETH. The phone used to call the public API itself and eat the 429. */
export const geckoMajors = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const tape = await pullMarket();
    if (tape.majors.solana?.usd || tape.majors.bitcoin?.usd || tape.majors.ethereum?.usd) return tape.majors;
  } catch {
    /* the analyst key is still the lane */
  }
  const r = await geckoGet("/simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true", 20_000);
  if (!r.ok || !r.body || typeof r.body !== "object") return null;
  return r.body as Record<string, { usd?: number; usd_24h_change?: number }>;
});

/** A mark the public API refuses. Empty when both lanes miss. */
export const mintFace = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ mint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/) }).parse(input))
  .handler(async ({ data }): Promise<{ image: string; symbol: string; name: string }> => {
    const r = await geckoGet(`/onchain/networks/solana/tokens/${data.mint}/info`, 6 * 60 * 60_000);
    const attrs = (r.body as { data?: { attributes?: { image_url?: string; symbol?: string; name?: string } } })?.data?.attributes;
    const image = typeof attrs?.image_url === "string" && attrs.image_url.startsWith("https://") ? attrs.image_url : "";
    return { image, symbol: attrs?.symbol || "", name: attrs?.name || "" };
  });

/** Price by mint. Jupiter stays first. This is the lane that still has a number when Jupiter does not. */
export async function geckoMintPrices(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const clean = [...new Set(ids.filter((id) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(id)))];
  for (let i = 0; i < clean.length; i += 30) {
    const chunk = clean.slice(i, i + 30);
    const r = await geckoGet(
      `/simple/token_price/solana?contract_addresses=${chunk.join(",")}&vs_currencies=usd`,
      20_000,
    );
    if (!r.ok || !r.body || typeof r.body !== "object") continue;
    const body = r.body as Record<string, { usd?: number }>;
    for (const id of chunk) {
      const row = body[id] || body[id.toLowerCase()];
      const px = Number(row?.usd);
      if (px > 0) out.set(id, px);
    }
  }
  return out;
}
