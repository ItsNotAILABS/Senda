import { createFileRoute } from "@tanstack/react-router";
import { askNode } from "@/lib/solana-nodes";
import { readBook } from "@/lib/tx-tape";
import { feeOf, historyOf, holdersOf, nodeFee, walletOf } from "@/lib/node-desk";
import { geckoGet } from "@/lib/gecko";
import { fetchZcashInfra, readZecPrice } from "@/lib/zcash-status.mjs";

const CHAIN = [
  "getBalance",
  "getTokenAccountsByOwner",
  "getAccountInfo",
  "getLatestBlockhash",
  "getSlot",
  "getBlockTime",
  "getRecentPrioritizationFees",
  "getMinimumBalanceForRentExemption",
  "getMultipleAccounts",
  "getSignaturesForAddress",
  "getTransaction",
  "getSignatureStatuses",
  "simulateTransaction",
  "sendTransaction",
  "getTokenSupply",
  "getTokenLargestAccounts",
  "getEpochInfo",
  "getSupply",
  "getBlock",
  "getProgramAccounts",
] as const;

const CHAIN_SET = new Set<string>(CHAIN);
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

type Call = { jsonrpc?: string; id?: unknown; method?: string; params?: unknown };

function fail(id: unknown, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

function field(params: unknown, name: string, index: number): unknown {
  if (Array.isArray(params)) {
    const at = params[index];
    if (at && typeof at === "object" && name in at) return (at as Record<string, unknown>)[name];
    return at;
  }
  if (params && typeof params === "object" && name in params) return (params as Record<string, unknown>)[name];
  return index === 0 ? params : undefined;
}

async function one(call: Call) {
  const id = call.id ?? null;
  if (call.jsonrpc !== "2.0" || typeof call.method !== "string") return fail(id, -32600, "Invalid request.");
  if (call.method === "getOrderBook" || call.method === "senda_getOrderBook") {
    const mint = String(field(call.params, "mint", 0) || "");
    if (!MINT.test(mint)) return fail(id, -32602, "Pass the mint.");
    try {
      const book = await readBook(mint);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          mint: book.mint,
          pool: book.pool,
          dex: book.dex,
          bids: book.bids,
          asks: book.asks,
          lastPrice: book.lastPrice,
          spread: book.spread,
          prints: book.prints.length,
          note: book.note,
          signs: false,
        },
      };
    } catch (e) {
      return fail(id, -32000, e instanceof Error ? e.message : "The book did not come back.");
    }
  }
  if (call.method === "senda_holders") {
    try {
      return { jsonrpc: "2.0", id, result: await holdersOf(String(field(call.params, "mint", 0) || "")) };
    } catch (e) {
      return fail(id, -32000, e instanceof Error ? e.message : "Holders did not come back.");
    }
  }
  if (call.method === "senda_wallet") {
    try {
      return { jsonrpc: "2.0", id, result: await walletOf(String(field(call.params, "address", 0) || "")) };
    } catch (e) {
      return fail(id, -32000, e instanceof Error ? e.message : "The wallet did not come back.");
    }
  }
  if (call.method === "senda_history") {
    try {
      const limit = Number(field(call.params, "limit", 1) || 10);
      return { jsonrpc: "2.0", id, result: await historyOf(String(field(call.params, "address", 0) || ""), limit) };
    } catch (e) {
      return fail(id, -32000, e instanceof Error ? e.message : "History did not come back.");
    }
  }
  if (call.method === "senda_fee") {
    try {
      const units = Number(field(call.params, "computeUnits", 0) || 200_000);
      return { jsonrpc: "2.0", id, result: await feeOf(units) };
    } catch (e) {
      return fail(id, -32000, e instanceof Error ? e.message : "The fee did not come back.");
    }
  }
  if (call.method === "zcash_status" || call.method === "zcash_tip") {
    return { jsonrpc: "2.0", id, result: await fetchZcashInfra() };
  }
  if (call.method === "zcash_price") {
    const priced = await geckoGet("/simple/price?ids=zcash&vs_currencies=usd&include_24hr_change=true", 30_000);
    return { jsonrpc: "2.0", id, result: readZecPrice(priced.ok ? priced.body : null) };
  }
  if (!CHAIN_SET.has(call.method)) return fail(id, -32601, "Method not offered.");
  const params = Array.isArray(call.params) ? call.params : [];
  if (params.length > 6) return fail(id, -32602, "Too many params.");
  try {
    const row = await askNode(call.method, params);
    return { jsonrpc: "2.0", id, result: row.result };
  } catch (e) {
    return fail(id, -32000, e instanceof Error ? e.message : "The chain did not answer.");
  }
}

export const Route = createFileRoute("/api/rpc")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        const rpc = `${origin}/api/rpc`;
        return Response.json({
          jsonrpc: "2.0",
          service: "senda",
          chain: "solana-mainnet",
          rpc,
          nodeUrls: { rpc, holders: rpc, wallet: rpc, history: rpc, fee: rpc },
          methods: [...CHAIN, "getOrderBook", "senda_holders", "senda_wallet", "senda_history", "senda_fee", "zcash_status", "zcash_tip", "zcash_price"],
          calls: {
            holders: { method: "senda_holders", params: ["<mint>"] },
            wallet: { method: "senda_wallet", params: ["<address>"] },
            history: { method: "senda_history", params: ["<address>", 10] },
            fee: { method: "senda_fee", params: [] },
            zcash: { method: "zcash_status", params: [] },
            zcashPrice: { method: "zcash_price", params: [] },
          },
          fee: nodeFee(),
          orderBook: "getOrderBook with the mint. Bids and asks are the swaps on the deepest Solana pools for that mint. Any mint, not a short list.",
          chainNote: "Point agents at this one URL. Solana reads are the ledger methods plus senda_holders, senda_wallet, senda_history, and senda_fee. Zcash reads are zcash_status, zcash_tip, and zcash_price. A Zcash payment is still the person's wallet. This process does not hold a Zcash key and does not send ZEC.",
        });
      },
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json(fail(null, -32700, "Parse error."), { status: 400 });
        }
        const batch = Array.isArray(body);
        const calls = (batch ? body : [body]).slice(0, 8) as Call[];
        if (!calls.length) return Response.json(fail(null, -32600, "Invalid request."), { status: 400 });
        const out = await Promise.all(calls.map((call) => one(call && typeof call === "object" ? call : {})));
        return Response.json(batch ? out : out[0]);
      },
    },
  },
});
