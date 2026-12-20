/** Names the ladder can price today. Each mint returned a live Jupiter price. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { cachedJson } from "@/lib/net-cache";
import { geckoGet, geckoMintPrices } from "@/lib/gecko";
import { PRESTOCK_MINTS } from "@/lib/phantom";

export type BoardGroup = "company" | "crypto" | "listed" | "stake";

export type BoardName = { symbol: string; mint: string; group: BoardGroup };

const CRYPTO: BoardName[] = [
  { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", group: "crypto" },
  { symbol: "ETH", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", group: "crypto" },
  { symbol: "BTC", mint: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", group: "crypto" },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", group: "crypto" },
  { symbol: "JLP", mint: "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4", group: "crypto" },
  { symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", group: "crypto" },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", group: "crypto" },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", group: "crypto" },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", group: "crypto" },
  { symbol: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", group: "crypto" },
  { symbol: "ORCA", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", group: "crypto" },
  { symbol: "RENDER", mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", group: "crypto" },
  { symbol: "PENGU", mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", group: "crypto" },
];

const LISTED: BoardName[] = [
  { symbol: "SPYx", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", group: "listed" },
  { symbol: "QQQx", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", group: "listed" },
  { symbol: "SQQQx", mint: "XsSPkcE4GbHiBacr8awTTHpwFBuznazcwEKgdvBCkoz", group: "listed" },
  { symbol: "USOx", mint: "XsXJBom7kFSxA6hc2ArzUwe6o6zyRU1AdHTfvev1HkG", group: "listed" },
  { symbol: "EWZx", mint: "XsvsSHRUz5dAmUGH9jvVnkEZRcLkgo7uJf1VWhSuVLk", group: "listed" },
  { symbol: "EWJx", mint: "XsaXKP7GaPDA3bLwtuFoZ2oGsaukfeS1v2U1xUeqwrp", group: "listed" },
  { symbol: "AAPLx", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", group: "listed" },
  { symbol: "NVDAx", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", group: "listed" },
  { symbol: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", group: "listed" },
  { symbol: "SPCXx", mint: "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8", group: "listed" },
  { symbol: "MSFTx", mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX", group: "listed" },
  { symbol: "AMZNx", mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg", group: "listed" },
  { symbol: "GOOGLx", mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN", group: "listed" },
  { symbol: "METAx", mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu", group: "listed" },
  { symbol: "AMDx", mint: "XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF", group: "listed" },
  { symbol: "NFLXx", mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL", group: "listed" },
  { symbol: "COINx", mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu", group: "listed" },
  { symbol: "HOODx", mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg", group: "listed" },
  { symbol: "PLTRx", mint: "XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4", group: "listed" },
  { symbol: "CRCLx", mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1", group: "listed" },
  { symbol: "MSTRx", mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ", group: "listed" },
  { symbol: "AVGOx", mint: "XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo", group: "listed" },
  { symbol: "INTCx", mint: "XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM", group: "listed" },
  { symbol: "IBMx", mint: "XspwhyYPdWVM8XBHZnpS9hgyag9MKjLRyE3tVfmCbSr", group: "listed" },
  { symbol: "JPMx", mint: "XsMAqkcKsUewDrzVkait4e5u4y8REgtyS7jWgCpLV2C", group: "listed" },
  { symbol: "Vx", mint: "XsqgsbXwWogGJsNcVZ3TyVouy2MbTkfCFhCGGGcQZ2p", group: "listed" },
  { symbol: "MAx", mint: "XsApJFV9MAktqnAc6jqzsHVujxkGm9xcSUffaBoYLKC", group: "listed" },
  { symbol: "LLYx", mint: "Xsnuv4omNoHozR6EEW5mXkw8Nrny5rB3jVfLqi6gKMH", group: "listed" },
  { symbol: "UNHx", mint: "XszvaiXGPwvk2nwb3o9C1CX4K6zH8sez11E6uyup6fe", group: "listed" },
  { symbol: "ORCLx", mint: "XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL", group: "listed" },
  { symbol: "UBERx", mint: "XsAsZLF4MmsvS1sDxRMrUz7REjHfwbC9UAMXSRBqgEB", group: "listed" },
  { symbol: "ASMLx", mint: "XshuHQ6o6SVpUNawvnnTMxsZ4tacZsNgVCLorv7TkFq", group: "listed" },
  { symbol: "BACx", mint: "XswsQk4duEQmCbGzfqUUWYmi7pV7xpJ9eEmLHXCaEQP", group: "listed" },
  { symbol: "CVXx", mint: "XsNNMt7WTNA2sV3jrb1NNfNgapxRF5i4i6GcnTRRHts", group: "listed" },
  { symbol: "PGx", mint: "XsYdjDjNUygZ7yGKfQaB6TxLh2gC6RRjzLtLAGJrhzV", group: "listed" },
  { symbol: "WMTx", mint: "Xs151QeqTCiuKtinzfRATnUESM2xTU6V9Wy8Vy538ci", group: "listed" },
  { symbol: "XOMx", mint: "XsaHND8sHyfMfsWPj6kSdd5VwvCayZvjYgKmmcNL5qh", group: "listed" },
  { symbol: "JNJx", mint: "XsGVi5eo1Dh2zUpic4qACcjuWGjNv8GCt3dm5XcX6Dn", group: "listed" },
  { symbol: "PFEx", mint: "XsAtbqkAP1HJxy7hFDeq7ok6yM43DQ9mQ1Rh861X8rw", group: "listed" },
  { symbol: "MRKx", mint: "XsnQnU7AdbRZYe2akqqpibDdXjkieGFfSkbkjX1Sd1X", group: "listed" },
  { symbol: "ABTx", mint: "XsHtf5RpxsQ7jeJ9ivNewouZKJHbPxhPoEy6yYvULr7", group: "listed" },
  { symbol: "AZNx", mint: "Xs3ZFkPYT2BN7qBMqf1j1bfTeTm1rFzEFSsQ1z3wAKU", group: "listed" },
  { symbol: "TMOx", mint: "Xs8drBWy3Sd5QY3aifG9kt9KFs2K3PGZmx7jWrsrk57", group: "listed" },
  { symbol: "CRMx", mint: "XsczbcQ3zfcgAEt9qHQES8pxKAVG5rujPSHQEXi4kaN", group: "listed" },
  { symbol: "NKEx", mint: "XsGYpMvKbVt6ViHqRd7cF3s746dAMFBQWcC49hB9VVP", group: "listed" },
  { symbol: "SBUXx", mint: "Xs9gd8SGbYQn9kkUYQayn46BdqQbvvUshEF6ZpRAzM7", group: "listed" },
  { symbol: "COSTx", mint: "XsiRaD8qZm1P3KViowDYFS8rZ8BYT2g7ZEeyztthRye", group: "listed" },
  { symbol: "PYPLx", mint: "XshWQWYVp5ff8CrAEsGmLVKD47nBWi3Ygn5v8wXK27G", group: "listed" },
  { symbol: "HDx", mint: "XszjVtyhowGjSC5odCqBpW1CtXXwXjYokymrk7fGKD3", group: "listed" },
  { symbol: "BAx", mint: "XsBcnKnZMsPaerLiUQ4eMFy4Fjysot4RugYXYDjiqCP", group: "listed" },
  { symbol: "GEx", mint: "XsfsBjSZoXXKJsxoSt8TyLYsjhBAKFaDPZTCQbFRirP", group: "listed" },
  { symbol: "CATx", mint: "XsRvd1meWQ9kW1SrZPa1jokQqmBoPWWjd6wGTgdp5E6", group: "listed" },
  { symbol: "GMEx", mint: "Xsf9mBktVB9BSU5kf4nHxPq5hCBJ2j2ui3ecFGxPRGc", group: "listed" },
  { symbol: "BLKx", mint: "Xs5ywCCaayf3TFdxFxuJCr25XMoqY6vdfJKkSHE4D6r", group: "listed" },
  { symbol: "MARAx", mint: "XsguBZPkM9BDmxspmWe29EmrYZBv21ENcC27Pqh7grB", group: "listed" },
  { symbol: "SPOTx", mint: "Xss3SfGpiR5nhJYsJ7gdd1qiNGxcsr5NX78rmGBDtND", group: "listed" },
  { symbol: "SHOPx", mint: "XsRN7n3AZDs577pgQSGbrbgznY5T9xERcjr4dK6vHnX", group: "listed" },
];

const STAKE: BoardName[] = [
  { symbol: "JitoSOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", group: "stake" },
  { symbol: "JupSOL", mint: "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v", group: "stake" },
  { symbol: "mSOL", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", group: "stake" },
  { symbol: "INF", mint: "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm", group: "stake" },
  { symbol: "bSOL", mint: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", group: "stake" },
  { symbol: "hSOL", mint: "he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A", group: "stake" },
  { symbol: "dSOL", mint: "Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ", group: "stake" },
  { symbol: "PSOL", mint: "pSo1f9nQXWgXibFtKf7NWYxb5enAM4qfP6UJSiXRQfL", group: "stake" },
  { symbol: "bbSOL", mint: "Bybit2vBJGhPF52GBdNaQfUJ6ZpThSgHBobjWZpLPb4B", group: "stake" },
  { symbol: "vSOL", mint: "vSoLxydx6akxyMD9XEcPvGYNGq6Nn66oqVb3UkGkei7", group: "stake" },
  { symbol: "JSOL", mint: "7Q2afV64in6N6SeZsAAB81TJzwDoD6zpqmHkzi9Dcavn", group: "stake" },
  { symbol: "BNSOL", mint: "BNso1VUJnh4zcfpZa6986Ea66P6TCp59hvtNJ8b1X85", group: "stake" },
  { symbol: "bonkSOL", mint: "BonK1YhkXEGLZzwtcvRTip3gAL9nCeQD7ppZBLXhtTs", group: "stake" },
  { symbol: "bpSOL", mint: "BPSoLzmLQn47EP5aa7jmFngRL8KC3TWAeAwXwZD8ip3P", group: "stake" },
  { symbol: "hyloSOL", mint: "hy1oXYgrBW6PVcJ4s6s2FKavRdwgWTXdfE69AxT7kPT", group: "stake" },
];

export const UNIVERSE: BoardName[] = [
  ...PRESTOCK_MINTS.filter(([s]) => s !== "POLYMARKET").map(([symbol, mint]) => ({ symbol, mint, group: "company" as const })),
  ...CRYPTO,
  ...STAKE,
  ...LISTED,
];

export type TapeRow = BoardName & { price: number; change: number; liquidity: number; volume: number; mcap: number; icon?: string };

/** One Jupiter price call for every name on the ladder. */
export const loadTape = createServerFn({ method: "GET" }).handler(async (): Promise<TapeRow[]> => {
  const body = await priced(UNIVERSE.map((n) => n.mint));
  const rows = UNIVERSE.map((n) => toRow(n, body[n.mint] || {})).filter((n) => n.price > 0);
  if (!rows.length) throw new Error("Prices did not come back.");
  return rows;
});

export const loadPulse = createServerFn({ method: "GET" }).handler(async (): Promise<Pulse> => pulse());

export type Pulse = { rows: TapeRow[]; slot: number; ms: number };

let lastPulse: Pulse | null = null;
let pulseAt = 0;
let pulseJob: Promise<Pulse> | null = null;
let lastSlot = 0;

type Quote = { usdPrice?: number; priceChange24h?: number; liquidity?: number; volume?: number; mcap?: number; icon?: string };

const PRICE_FRESH = 6_000;
const PRICE_KEEP = 20_000;
let quoteBook: { at: number; map: Record<string, Quote> } | null = null;
let quoteJob: Promise<Record<string, Quote>> | null = null;

function chunksOf(ids: string[], size: number): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
  return chunks;
}

function remembered(ids: string[]): Record<string, Quote> {
  const out: Record<string, Quote> = {};
  const map = quoteBook?.map;
  if (!map) return out;
  for (const id of ids) if (map[id]) out[id] = map[id];
  return out;
}

function keepQuotes(ids: string[], fresh: Record<string, Quote>) {
  const map = { ...(quoteBook?.map || {}) };
  for (const id of ids) {
    const next = fresh[id];
    const prev = map[id];
    if (!next || !(Number(next.usdPrice) > 0)) continue;
    map[id] = {
      usdPrice: next.usdPrice,
      priceChange24h: Number(next.priceChange24h) || Number(prev?.priceChange24h) || 0,
      liquidity: Number(next.liquidity) || Number(prev?.liquidity) || 0,
      volume: Number(next.volume) || Number(prev?.volume) || 0,
      mcap: Number(next.mcap) || Number(prev?.mcap) || 0,
      icon: next.icon || prev?.icon || "",
    };
  }
  quoteBook = { at: Date.now(), map };
}

function paintPulse(rows: TapeRow[]) {
  if (!lastPulse) return;
  const byMint = new Map(rows.map((row) => [row.mint, row]));
  lastPulse = { ...lastPulse, rows: lastPulse.rows.map((row) => byMint.get(row.mint) || row) };
}

/** Jupiter's price route, not the search route. Search is only for what this missed. */
async function priceNow(ids: string[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {};
  await Promise.all(
    chunksOf(ids, 50).map(async (chunk) => {
      try {
        const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${chunk.join(",")}`, 6_000);
        if (!r.ok || !r.body || typeof r.body !== "object") return;
        const body = r.body as Record<string, { usdPrice?: number; priceChange24h?: number; liquidity?: number }>;
        for (const id of chunk) {
          const price = Number(body[id]?.usdPrice) || 0;
          if (!(price > 0)) continue;
          out[id] = { usdPrice: price, priceChange24h: Number(body[id]?.priceChange24h) || 0, liquidity: Number(body[id]?.liquidity) || 0, volume: 0, mcap: 0, icon: "" };
        }
      } catch {
        /* this batch missed */
      }
    }),
  );
  return out;
}

/** Volume, mark change, and the logo. Not on the path that paints the price. */
async function searchQuotes(ids: string[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {};
  await Promise.all(
    chunksOf(ids, 20).map(async (chunk) => {
      try {
        const r = await cachedJson(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(chunk.join(","))}`, 15_000);
        if (!r.ok || !Array.isArray(r.body)) return;
        for (const raw of r.body as Array<{ id?: string; icon?: string; usdPrice?: number; liquidity?: number; mcap?: number; stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number } }>) {
          const id = raw.id || "";
          const price = Number(raw.usdPrice) || 0;
          if (!chunk.includes(id) || !(price > 0)) continue;
          const icon = typeof raw.icon === "string" && raw.icon.startsWith("https://") ? raw.icon : "";
          out[id] = {
            usdPrice: price,
            priceChange24h: Number(raw.stats24h?.priceChange) || 0,
            liquidity: Number(raw.liquidity) || 0,
            volume: Number(raw.stats24h?.buyVolume || 0) + Number(raw.stats24h?.sellVolume || 0),
            mcap: Number(raw.mcap) || 0,
            icon,
          };
        }
      } catch {
        /* the price already on the book stays */
      }
    }),
  );
  return out;
}

async function fillQuotes(ids: string[]): Promise<Record<string, Quote>> {
  const fast = await priceNow(ids);
  const missed = ids.filter((id) => !(Number(fast[id]?.usdPrice) > 0));
  if (missed.length) Object.assign(fast, await searchQuotes(missed));
  keepQuotes(ids, fast);
  const covered = remembered(ids);
  void searchQuotes(ids).then((extra) => {
    if (!Object.keys(extra).length) return;
    keepQuotes(ids, extra);
    const rows = UNIVERSE.map((n) => {
      const row = quoteBook?.map[n.mint];
      if (!row || !(Number(row.usdPrice) > 0)) return null;
      return toRow(n, row);
    }).filter((row): row is TapeRow => !!row);
    if (rows.length) paintPulse(rows);
  }).catch(() => undefined);
  return covered;
}

async function priced(ids: string[]): Promise<Record<string, Quote>> {
  const age = quoteBook ? Date.now() - quoteBook.at : Infinity;
  const covered = !!quoteBook && ids.every((id) => Number(quoteBook?.map[id]?.usdPrice) > 0);
  if (covered && age < PRICE_FRESH) return remembered(ids);
  if (covered && age < PRICE_KEEP) {
    void fillQuotes(ids);
    return remembered(ids);
  }
  if (quoteJob) return quoteJob;
  quoteJob = fillQuotes(ids).finally(() => {
    quoteJob = null;
  });
  return quoteJob;
}

function houseIcon(symbol: string, mint: string, remote: string): string {
  if (remote.startsWith("https://") || remote.startsWith("/")) return remote;
  const key = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const brand: Record<string, string> = {
    OPENAI: "/logos/openai.png",
    ANTHROPIC: "/logos/anthropic.png",
    SPACEX: "/logos/spacex.png",
    SPCX: "/logos/spacex.png",
    ANDURIL: "/logos/anduril.png",
    NEURALINK: "/logos/neuralink.png",
    FIGUREAI: "/logos/figureai.png",
    KALSHI: "/logos/kalshi.png",
    XAI: "/logos/xai.png",
    POLYMARKET: "/logos/polymarket.png",
  };
  if (brand[key]) return brand[key];
  const hit = symbol.trim().match(/^([A-Za-z]{1,5})x$/);
  if (hit) return hit[1].toUpperCase() === "SPCX" ? "/logos/spacex.png" : `https://assets.parqet.com/logos/symbol/${hit[1].toUpperCase()}`;
  if (mint.startsWith("Xs") || mint.startsWith("Pre") || mint.length < 32) return "";
  return `https://cdn.jsdelivr.net/gh/solana-labs/token-list@main/assets/mainnet/${mint}/logo.png`;
}

function toRow(n: BoardName, row: Quote): TapeRow {
  const icon = houseIcon(n.symbol, n.mint, row.icon || "");
  return { ...n, price: Number(row.usdPrice) || 0, change: Number(row.priceChange24h) || 0, liquidity: Number(row.liquidity) || 0, volume: Number(row.volume) || 0, mcap: Number(row.mcap) || 0, icon };
}

function pullSlot() {
  void fetch("https://solana-rpc.publicnode.com", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSlot", params: [{ commitment: "processed" }] }),
    signal: AbortSignal.timeout(4_000),
  })
    .then(async (r) => {
      const j = (await r.json()) as { result?: number };
      const slot = Number(j.result) || 0;
      if (slot > 0) lastSlot = slot;
    })
    .catch(() => undefined);
}

async function buildPulse(): Promise<Pulse> {
  const t0 = Date.now();
  const price = await priced(UNIVERSE.map((n) => n.mint));
  pullSlot();
  const fresh = UNIVERSE.map((n) => toRow(n, price[n.mint] || {})).filter((n) => n.price > 0);
  const prior = new Map((lastPulse?.rows || []).map((row) => [row.mint, row]));
  for (const row of fresh) prior.set(row.mint, row);
  const rows = [...prior.values()];
  if (!rows.length && lastPulse) return lastPulse;
  const next = { rows, slot: lastSlot, ms: Date.now() - t0 };
  if (rows.length) {
    lastPulse = next;
    pulseAt = Date.now();
  }
  return next;
}

async function pulse(): Promise<Pulse> {
  const age = pulseAt ? Date.now() - pulseAt : Infinity;
  if (lastPulse && age < PRICE_FRESH) return lastPulse;
  if (lastPulse && age < PRICE_KEEP) {
    if (!pulseJob) pulseJob = buildPulse().finally(() => { pulseJob = null; });
    return lastPulse;
  }
  if (pulseJob) return pulseJob;
  pulseJob = buildPulse().finally(() => { pulseJob = null; });
  return pulseJob;
}

const SPOT: Record<string, string> = {
  So11111111111111111111111111111111111111112: "solana",
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": "bitcoin",
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": "ethereum",
  "5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW": "pax-gold",
};
const EURC = "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr";
const MXNE = "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa";

async function spotFallback(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const names = [...new Set(ids.map((id) => SPOT[id]).filter(Boolean))];
  if (names.length) {
    const r = await geckoGet(`/simple/price?ids=${names.join(",")}&vs_currencies=usd`, 20_000);
    if (r.ok) {
      const body = r.body as Record<string, { usd?: number }>;
      for (const id of ids) {
        const px = Number(body[SPOT[id] || ""]?.usd);
        if (px > 0) out.set(id, px);
      }
    }
  }
  if (ids.includes(EURC) || ids.includes(MXNE)) {
    const r = await cachedJson("https://api.frankfurter.app/latest?from=USD&to=EUR,MXN", 60_000);
    if (r.ok) {
      const rates = (r.body as { rates?: { EUR?: number; MXN?: number } }).rates || {};
      if (rates.EUR && rates.EUR > 0) out.set(EURC, 1 / rates.EUR);
      if (rates.MXN && rates.MXN > 0) out.set(MXNE, 1 / rates.MXN);
    }
  }
  return out;
}

/** Prices for mints this wallet holds that are not already on the ladder. */
export const priceMints = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ ids: z.array(z.string().min(32).max(48)).max(40) }).parse(input))
  .handler(async ({ data }): Promise<Array<{ mint: string; price: number }>> => {
    if (!data.ids.length) return [];
    const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${data.ids.join(",")}`, 15_000);
    const body = r.ok ? (r.body as Record<string, { usdPrice?: number }>) : {};
    const missing = data.ids.filter((mint) => !(Number(body[mint]?.usdPrice) > 0));
    const byMint = missing.length ? await geckoMintPrices(missing) : new Map<string, number>();
    const still = missing.filter((mint) => !(byMint.get(mint) && (byMint.get(mint) || 0) > 0));
    const fallback = still.length ? await spotFallback(still) : new Map<string, number>();
    return data.ids.map((mint) => ({ mint, price: Number(body[mint]?.usdPrice) || byMint.get(mint) || fallback.get(mint) || 0 }));
  });

