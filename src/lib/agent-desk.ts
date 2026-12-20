/** What an agent is allowed to read. Prices, headlines, and receipts. It does not sign. */

import { createServerFn } from "@tanstack/react-start";
import { readHost } from "@/lib/host-dir";
import { solscanTx, type ChainRow } from "@/lib/chain-book";

const FEEDS = [
  { desk: "crypto" as const, source: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { desk: "crypto" as const, source: "The Block", url: "https://www.theblock.co/rss.xml" },
  { desk: "finance" as const, source: "CNBC", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
  { desk: "macro" as const, source: "FT", url: "https://www.ft.com/markets?format=rss" },
];

export type AgentBoard = {
  wire: { title: string; source: string; url: string }[];
  tape: { symbol: string; price: number; change: number }[];
  chain: { symbol: string; side: string; solscan: string }[];
};

export async function readAgentDesk(): Promise<AgentBoard> {
  const [{ pullMarket }, { pullWire }] = await Promise.all([import("@/lib/market-engine"), import("@/lib/wire-run")]);
  const [market, wire, raw] = await Promise.all([
    pullMarket().catch(() => null),
    pullWire(FEEDS).catch(() => []),
    readHost("chain-book.json").catch(() => null),
  ]);
  const majors = market?.majors || {};
  const tape = [
    majors.solana?.usd ? { symbol: "SOL", price: majors.solana.usd, change: majors.solana.usd_24h_change || 0 } : null,
    majors.bitcoin?.usd ? { symbol: "BTC", price: majors.bitcoin.usd, change: majors.bitcoin.usd_24h_change || 0 } : null,
    majors.ethereum?.usd ? { symbol: "ETH", price: majors.ethereum.usd, change: majors.ethereum.usd_24h_change || 0 } : null,
    ...(market?.coins || []).slice(0, 5).map((row) => ({ symbol: row.symbol, price: row.price, change: row.change })),
  ].filter((row): row is { symbol: string; price: number; change: number } => !!row && row.price > 0);
  let chain: AgentBoard["chain"] = [];
  if (raw) {
    try {
      const rows = JSON.parse(raw) as ChainRow[];
      chain = (Array.isArray(rows) ? rows : []).slice(0, 5).map((row) => ({
        symbol: row.symbol,
        side: row.side,
        solscan: solscanTx(row.signature),
      }));
    } catch {
      chain = [];
    }
  }
  return {
    wire: wire.slice(0, 6).map((row) => ({ title: row.title, source: row.source, url: row.url })),
    tape: tape.slice(0, 8),
    chain,
  };
}

export const agentDesk = createServerFn({ method: "GET" }).handler(async () => readAgentDesk());
