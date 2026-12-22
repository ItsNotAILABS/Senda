/** Listed tokenized equities (xStocks) and the Kamino market that lends against them. */

import { createServerFn } from "@tanstack/react-start";
import { cachedJson } from "@/lib/net-cache";
import { SWAP_BOOK } from "@/lib/swap-book";

export const XSTOCKS_MARKET = "5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua";
export const KAMINO_MARKET = `https://kamino.com/markets/${XSTOCKS_MARKET}`;
const ASSETS = "https://api.xstocks.fi/api/v2/public/assets";
const METRICS = `https://api.kamino.finance/kamino-market/${XSTOCKS_MARKET}/reserves/metrics`;
const LIST_TTL_MS = 5 * 60 * 1000;

type AssetNode = {
  symbol?: string;
  name?: string;
  isTradingHalted?: boolean;
  trading?: { tradingHoursMode?: string; openNow?: boolean; currentPeriod?: string };
  deployments?: Array<{ network?: string; address?: string }>;
};

let listCache: { at: number; rows: ListedStock[] } | null = null;

function solAddress(node: AssetNode): string {
  const row = (node.deployments ?? []).find((d) => d.network === "Solana" && (d.address?.length ?? 0) >= 32);
  return row?.address ?? "";
}

/** One paged catalog. Do not request each symbol. Those calls 404. */
export async function listSolanaXStocks(): Promise<ListedStock[]> {
  if (listCache && Date.now() - listCache.at < LIST_TTL_MS) return listCache.rows;
  const rows: ListedStock[] = [];
  const seen = new Set<string>();
  for (let page = 0; page <= 40; page++) {
    const res = await fetch(`${ASSETS}?page=${page}`, { headers: { accept: "application/json", "user-agent": "Senda" } });
    if (!res.ok) break;
    const body = (await res.json()) as { nodes?: AssetNode[]; page?: { hasNextPage?: boolean } };
    for (const node of body.nodes ?? []) {
      const mint = solAddress(node);
      const symbol = node.symbol || "";
      if (!mint || !symbol || seen.has(mint)) continue;
      seen.add(mint);
      rows.push({
        symbol,
        name: node.name || symbol,
        mint,
        open: Boolean(node.trading?.openNow),
        halted: Boolean(node.isTradingHalted),
        hours: hoursLabel(node.trading?.tradingHoursMode),
        period: node.trading?.currentPeriod || "",
      });
    }
    if (!body.page?.hasNextPage) break;
  }
  if (rows.length) listCache = { at: Date.now(), rows };
  return rows;
}

export type ListedStock = {
  symbol: string;
  name: string;
  mint: string;
  open: boolean;
  halted: boolean;
  hours: string;
  period: string;
  impactPct?: number;
  route?: string;
  price?: number;
  change?: number;
  liquidity?: number;
  volume?: number;
};

export type StockReserve = {
  symbol: string;
  mint: string;
  maxLtv: number;
  borrowApy: number;
  supplyApy: number;
  supplyUsd: number;
  borrowUsd: number;
};

export type EquityBook = { stocks: ListedStock[]; reserves: StockReserve[] };

function hoursLabel(mode: string | undefined): string {
  if (mode === "TwentyFourFive") return "24/5";
  if (mode === "TwentyFourSeven") return "24/7";
  return mode || "session";
}

type Quote = { price: number; change: number; liquidity: number; volume: number };

const remembered = new Map<string, Quote | null>();
let rememberedAt = 0;

/** Price a slice of the book per call. The rest stay listed and fill on the next pass. */
async function quoteMints(ids: string[]): Promise<Record<string, Quote>> {
  const now = Date.now();
  if (now - rememberedAt > 3 * 60_000) {
    remembered.clear();
    rememberedAt = now;
  }
  const missing = ids.filter((id) => !remembered.has(id)).slice(0, 400);
  const chunks: string[][] = [];
  for (let i = 0; i < missing.length; i += 40) chunks.push(missing.slice(i, i + 40));
  for (let i = 0; i < chunks.length; i += 2) {
    await Promise.all(
      chunks.slice(i, i + 2).map(async (chunk) => {
        const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${chunk.join(",")}`, 20_000);
        if (!r.ok || !r.body || typeof r.body !== "object" || Array.isArray(r.body)) return;
        const body = r.body as Record<string, { usdPrice?: number; priceChange24h?: number; liquidity?: number }>;
        const found = chunk.filter((id) => Number(body[id]?.usdPrice) > 0);
        if (found.length === 0) return;
        for (const id of chunk) {
          const price = Number(body[id]?.usdPrice) || 0;
          if (!(price > 0)) {
            remembered.set(id, null);
            continue;
          }
          remembered.set(id, {
            price,
            change: Number(body[id]?.priceChange24h) || 0,
            liquidity: Number(body[id]?.liquidity) || 0,
            volume: 0,
          });
        }
      }),
    );
  }
  const out: Record<string, Quote> = {};
  for (const id of ids) {
    const quote = remembered.get(id);
    if (quote) out[id] = quote;
  }
  return out;
}

export async function fetchEquityBook(): Promise<EquityBook> {
  let reserves: StockReserve[] = [];
  try {
    const metricsRes = await fetch(METRICS, { headers: { accept: "application/json", "user-agent": "Senda" } });
    if (metricsRes.ok) {
      const metrics = (await metricsRes.json()) as Array<{
        liquidityToken?: string;
        liquidityTokenMint?: string;
        maxLtv?: string;
        borrowApy?: string;
        supplyApy?: string;
        totalSupplyUsd?: string;
        totalBorrowUsd?: string;
      }>;
      reserves = metrics
        .filter((m) => m.liquidityToken && m.liquidityTokenMint)
        .map((m) => ({
          symbol: m.liquidityToken as string,
          mint: m.liquidityTokenMint as string,
          maxLtv: Number(m.maxLtv) || 0,
          borrowApy: Number(m.borrowApy) || 0,
          supplyApy: Number(m.supplyApy) || 0,
          supplyUsd: Number(m.totalSupplyUsd) || 0,
          borrowUsd: Number(m.totalBorrowUsd) || 0,
        }));
    }
  } catch {
    /* A Kamino miss does not delete the share list. */
  }

  const listed = await listSolanaXStocks();
  const seen = new Set(listed.map((row) => row.mint));
  for (const coin of SWAP_BOOK) {
    if (coin.group !== "Stocks" || seen.has(coin.mint)) continue;
    seen.add(coin.mint);
    listed.push({ symbol: coin.symbol, name: coin.name, mint: coin.mint, open: false, halted: false, hours: "listed", period: "" });
  }
  const lead = ["SPYx", "QQQx", "TSLAx", "NVDAx", "AAPLx", "MSFTx", "AMZNx", "GOOGLx", "METAx", "AMDx", "COINx", "NFLXx", "CRCLx", "PLTRx", "MSTRx", "IBMx", "CVXx", "LLYx", "UBERx", "GSEx"];
  const ordered = listed.slice().sort((a, b) => {
    const ai = lead.indexOf(a.symbol);
    const bi = lead.indexOf(b.symbol);
    if (ai < 0 && bi < 0) return 0;
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  const quotes = await quoteMints(ordered.map((row) => row.mint)).catch(() => ({}) as Record<string, Quote>);
  const stocks = listed
    .map((row) => {
      const quote = quotes[row.mint];
      return quote ? { ...row, ...quote } : row;
    })
    .sort((a, b) => {
      const ap = a.price || 0;
      const bp = b.price || 0;
      if ((bp > 0) !== (ap > 0)) return bp > 0 ? 1 : -1;
      return (b.liquidity || 0) - (a.liquidity || 0) || a.symbol.localeCompare(b.symbol);
    });

  return { stocks, reserves };
}

export const getEquityBook = createServerFn({ method: "GET" }).handler(async () => fetchEquityBook());
