/** Tokens other launchpads already listed. Senda does not mint them. A buy is the same Jupiter quote as any other mint. */

import { createServerFn } from "@tanstack/react-start";

export type LaunchTapeRow = {
  mint: string;
  name: string;
  symbol: string;
  description: string;
  venue: "Raydium" | "Dexscreener";
  url: string;
  /** Quote mint while the coin is still on a LaunchLab curve. Empty once it has graduated. */
  quoteMint?: string;
  quoteSymbol?: string;
  quoteDecimals?: number;
  live?: boolean;
};

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

async function raydium(): Promise<LaunchTapeRow[]> {
  const res = await fetch(
    "https://launch-mint-v1.raydium.io/get/list?sort=marketCap&size=20&mintType=default&includeNsfw=false",
    { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12_000) },
  );
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: { rows?: Array<Record<string, unknown>> } };
  const rows = json.data?.rows ?? [];
  return rows.flatMap((row) => {
    const mint = clean(row.mint, 48);
    if (!MINT.test(mint)) return [];
    const symbol = clean(row.symbol, 16).replace(/^\$/, "") || "TOKEN";
    const quote = row.mintB as { address?: string; symbol?: string; decimals?: number } | undefined;
    const finishing = Number(row.finishingRate);
    return [
      {
        mint,
        name: clean(row.name, 80) || symbol,
        symbol,
        description: clean(row.description, 280),
        venue: "Raydium" as const,
        url: `https://raydium.io/launchpad/token/?mint=${mint}`,
        quoteMint: clean(quote?.address, 48),
        quoteSymbol: clean(quote?.symbol, 12) || "SOL",
        quoteDecimals: Number.isInteger(quote?.decimals) ? quote?.decimals : 9,
        live: finishing < 100,
      },
    ];
  });
}

async function dexscreener(): Promise<LaunchTapeRow[]> {
  const res = await fetch("https://api.dexscreener.com/token-profiles/latest/v1", {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as Array<Record<string, unknown>>;
  if (!Array.isArray(json)) return [];
  return json.flatMap((row) => {
    if (row.chainId !== "solana") return [];
    const mint = clean(row.tokenAddress, 48);
    if (!MINT.test(mint)) return [];
    const description = clean(row.description, 280);
    const symbol = (description.split(/[^A-Za-z0-9]/).find((part) => part.length >= 2 && part.length <= 10) || "TOKEN").toUpperCase();
    return [
      {
        mint,
        name: description.slice(0, 48) || symbol,
        symbol,
        description,
        venue: "Dexscreener" as const,
        url: clean(row.url, 180) || `https://dexscreener.com/solana/${mint}`,
      },
    ];
  });
}

export const loadLaunchTape = createServerFn({ method: "GET" }).handler(async (): Promise<LaunchTapeRow[]> => {
  const [ray, dex] = await Promise.all([raydium().catch(() => []), dexscreener().catch(() => [])]);
  const seen = new Set<string>();
  const rows: LaunchTapeRow[] = [];
  for (const row of [...ray, ...dex]) {
    if (seen.has(row.mint)) continue;
    seen.add(row.mint);
    rows.push(row);
    if (rows.length >= 24) break;
  }
  return rows;
});
