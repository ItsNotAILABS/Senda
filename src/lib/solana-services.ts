/** One implementation of the Solana API. The REST door, the harness, and MCP all call this. */

import { remember } from "@/lib/api-cache";
import { opById } from "@/lib/api-catalog";
import { cachedJson } from "@/lib/net-cache";
import { feeOf, historyOf, holdersOf, walletOf } from "@/lib/node-desk";
import { askNode } from "@/lib/solana-nodes";
import { loadBars } from "@/lib/print-bars";
import { readBook } from "@/lib/tx-tape";
import { buildBatch, buildSwap, buildTransfer, parseLegs, payAction, submitSigned } from "@/lib/chain-actions";

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const NAMED: Record<string, { mint: string; decimals: number }> = {
  SOL: { mint: SOL, decimals: 9 },
  USDC: { mint: USDC, decimals: 6 },
  USDT: { mint: USDT, decimals: 6 },
};

type Bag = Record<string, string>;

function need(bag: Bag, key: string): string {
  const value = (bag[key] || "").trim();
  if (!value) throw new Error(`Pass ${key}.`);
  return value;
}

function asset(raw: string): { mint: string; decimals: number } {
  const named = NAMED[raw.trim().toUpperCase()];
  if (named) return named;
  if (KEY.test(raw.trim())) return { mint: raw.trim(), decimals: raw.trim() === SOL ? 9 : 6 };
  throw new Error("Pass SOL, USDC, USDT, or a mint.");
}

async function prices(mints: string[]) {
  const ids = [...new Set(mints.filter((id) => KEY.test(id)))].slice(0, 50);
  if (!ids.length) throw new Error("Pass mints.");
  return remember(`price:${ids.slice().sort().join(",")}`, 5_000, 40_000, async () => {
    const r = await cachedJson(`https://lite-api.jup.ag/price/v3?ids=${ids.join(",")}`, 5_000);
    if (!r.ok || !r.body || typeof r.body !== "object") throw new Error(r.status === 429 ? "retry" : "Prices did not come back.");
    const body = r.body as Record<string, { usdPrice?: number; priceChange24h?: number }>;
    return {
      prices: ids.map((mint) => ({
        mint,
        usd: Number(body[mint]?.usdPrice) || 0,
        change: Number(body[mint]?.priceChange24h) || 0,
      })),
    };
  });
}

type TokenRow = {
  id?: string;
  symbol?: string;
  name?: string;
  icon?: string;
  usdPrice?: number;
  liquidity?: number;
  holderCount?: number;
  mcap?: number;
  organicScore?: number;
  audit?: { mintAuthorityDisabled?: boolean; freezeAuthorityDisabled?: boolean; topHoldersPercentage?: number };
  stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number };
};

async function board(kind: "toptrending" | "toptraded") {
  return remember(`board:${kind}`, 20_000, 120_000, async () => {
    const r = await cachedJson(`https://lite-api.jup.ag/tokens/v2/${kind}/24h?limit=24`, 20_000);
    if (!r.ok || !Array.isArray(r.body)) throw new Error(r.status === 429 ? "retry" : "The board did not come back.");
    const rows = (r.body as TokenRow[])
      .filter((row) => row.id && row.symbol && Number(row.usdPrice) > 0)
      .slice(0, 20)
      .map((row) => ({
        mint: row.id,
        symbol: row.symbol,
        name: row.name || row.symbol,
        price: Number(row.usdPrice) || 0,
        change: Number(row.stats24h?.priceChange) || 0,
        volume: Number(row.stats24h?.buyVolume || 0) + Number(row.stats24h?.sellVolume || 0),
        liquidity: Number(row.liquidity) || 0,
        holders: Number(row.holderCount) || 0,
      }));
    return { rows };
  });
}

async function tokenOf(mint: string): Promise<TokenRow | null> {
  return remember(`token:${mint}`, 30_000, 180_000, async () => {
    const r = await cachedJson(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`, 30_000);
    if (!r.ok || !Array.isArray(r.body)) return null;
    return (r.body as TokenRow[]).find((row) => row.id === mint) || null;
  });
}

function grade(row: TokenRow | null): { call: "go" | "caution" | "no-go"; letter: "A" | "B" | "C" | "D"; why: string } {
  const mintOff = row?.audit?.mintAuthorityDisabled === true;
  const freezeOff = row?.audit?.freezeAuthorityDisabled === true;
  const liq = Number(row?.liquidity) || 0;
  const holders = Number(row?.holderCount) || 0;
  if (!row) return { call: "caution", letter: "D", why: "Jupiter has no record of this mint." };
  if (!mintOff || !freezeOff) return { call: "no-go", letter: "D", why: !mintOff ? "Mint authority is still on." : "Freeze authority is still on." };
  if (liq >= 10_000 && holders >= 100) return { call: "go", letter: "A", why: "Authorities are off, and the pool and holder count are real." };
  if (liq >= 1_000) return { call: "caution", letter: "B", why: "Authorities are off. The pool is still thin." };
  return { call: "caution", letter: "C", why: "Authorities are off. Almost no pool." };
}

async function quote(from: string, to: string, amount: number) {
  const input = asset(from);
  const output = asset(to);
  const raw = Math.round(amount * 10 ** input.decimals);
  if (!(raw > 0)) throw new Error("Pass an amount.");
  return remember(`quote:${input.mint}:${output.mint}:${raw}`, 8_000, 30_000, async () => {
    const r = await cachedJson(
      `https://lite-api.jup.ag/swap/v1/quote?inputMint=${input.mint}&outputMint=${output.mint}&amount=${raw}&slippageBps=50`,
      8_000,
    );
    if (!r.ok || !r.body || typeof r.body !== "object") throw new Error(r.status === 429 ? "retry" : "The quote did not come back.");
    const body = r.body as { outAmount?: string; priceImpactPct?: string; routePlan?: unknown[] };
    const out = Number(body.outAmount || 0) / 10 ** output.decimals;
    return {
      from: input.mint,
      to: output.mint,
      inAmount: amount,
      outAmount: out,
      impact: Number(body.priceImpactPct) || 0,
      hops: Array.isArray(body.routePlan) ? body.routePlan.length : 0,
      signs: false,
    };
  });
}

async function depth(mint: string) {
  const id = need({ mint }, "mint");
  if (!KEY.test(id)) throw new Error("Pass the mint.");
  const sizes = [100, 1_000, 10_000, 100_000];
  const rows = await Promise.all(sizes.map(async (usd) => {
    try {
      const row = await quote("USDC", id, usd);
      return { usd, out: row.outAmount, impact: Math.abs(row.impact) * (Math.abs(row.impact) < 1 ? 100 : 1) };
    } catch {
      return { usd, out: 0, impact: null as number | null };
    }
  }));
  const under = rows.filter((row) => row.impact != null && row.impact < 1);
  return { mint: id, buys: rows, largestUnderOnePct: under.length ? under[under.length - 1].usd : 0 };
}

export async function solanaService(op: string, bag: Bag): Promise<Record<string, unknown>> {
  const known = opById(op);
  const id = known?.id || op;
  if (id === "price") return prices(need(bag, "mints").split(/[\s,]+/));
  if (id === "trending") return board("toptrending");
  if (id === "volume") return board("toptraded");
  if (id === "quote" || id === "swap_quote") return quote(need(bag, "from"), need(bag, "to"), Number(need(bag, "amount")));
  if (id === "holders") return holdersOf(need(bag, "mint"));
  if (id === "wallet") return walletOf(need(bag, "address"));
  if (id === "history") return historyOf(need(bag, "address"), Number(bag.limit) || 25);
  if (id === "fee" || id === "node_fee") return feeOf();
  if (id === "validate" || id === "validate_address") {
    const address = need(bag, "address");
    return { address, valid: KEY.test(address), signs: false };
  }
  if (id === "safety" || id === "token_safety") {
    const mint = need(bag, "mint");
    const row = await tokenOf(mint);
    const graded = grade(row);
    return { mint, call: graded.call, why: graded.why, holders: Number(row?.holderCount) || 0, liquidity: Number(row?.liquidity) || 0, topHoldersPct: Number(row?.audit?.topHoldersPercentage) || 0, signs: false };
  }
  if (id === "launch" || id === "token_launch") {
    const mint = need(bag, "mint");
    const row = await tokenOf(mint);
    const graded = grade(row);
    return { mint, grade: graded.letter, call: graded.call, why: graded.why, signs: false };
  }
  if (id === "depth" || id === "liquidity_depth") return depth(need(bag, "mint"));
  if (id === "risk" || id === "swap_risk") {
    const from = need(bag, "from");
    const to = need(bag, "to");
    const amount = Number(need(bag, "amount"));
    const quoted = await quote(from, to, amount);
    const impact = Math.abs(quoted.impact) * (Math.abs(quoted.impact) < 1 ? 100 : 1);
    const other = asset(from).mint === USDC || asset(from).mint === SOL ? asset(to).mint : asset(from).mint;
    const screen = NAMED[other] || other === SOL || other === USDC ? null : await tokenOf(other);
    const gated = screen ? grade(screen) : { call: "go" as const, why: "Both sides are SOL or a stablecoin." };
    const call = gated.call === "no-go" ? "no-go" : impact > 5 ? "no-go" : impact > 1 || gated.call === "caution" ? "caution" : "go";
    return { call, impact, why: call === "go" ? gated.why : impact > 1 ? `Impact is ${impact.toFixed(2)}%.` : gated.why, quote: quoted, signs: false };
  }
  if (id === "history_bars" || id === "price_history") return barsOf(need(bag, "mint"), bag.span || "60");
  if (id === "pools" || id === "liquidity_pools") return poolsOf(need(bag, "mint"));
  if (id === "book" || id === "order_book") return bookOf(need(bag, "mint"));
  if (id === "launches" || id === "new_launches") return launchesOf();
  if (id === "basis" || id === "cost_basis") return basisOf(need(bag, "address"));
  if (id === "spend" || id === "spend_check") return spendOf(need(bag, "address"), Number(need(bag, "usd")), Number(bag.cap) || 100, bag.to || "");
  if (id === "batch" || id === "batch_payout") {
    const asset = (bag.asset || "USDC").toUpperCase();
    if (asset !== "USDC" && asset !== "USDT" && asset !== "SOL") throw new Error("Asset is USDC, USDT, or SOL.");
    return buildBatch(need(bag, "from"), parseLegs(need(bag, "legs")), asset);
  }
  if (id === "transfer") {
    const asset = (bag.asset || "USDC").toUpperCase();
    if (asset !== "USDC" && asset !== "USDT" && asset !== "SOL") throw new Error("Asset is USDC, USDT, or SOL.");
    return buildTransfer(need(bag, "from"), need(bag, "to"), Number(need(bag, "amount")), asset);
  }
  if (id === "swap" || id === "swap_transaction") {
    const taker = bag.taker || bag.account || bag.from || "";
    const input = asset(need(bag, "from"));
    const output = asset(need(bag, "to"));
    const raw = String(Math.round(Number(need(bag, "amount")) * 10 ** input.decimals));
    return buildSwap(taker, input.mint, output.mint, raw);
  }
  if (id === "submit" || id === "submit_transaction") return submitSigned(need(bag, "signed"));
  if (id === "blink" || id === "pay_action") return payAction("", bag.to || "", bag.amount || "", bag.asset || "USDC");
  throw new Error("That service is not on this node.");
}

type Bal = { owner?: string; mint?: string; uiTokenAmount?: { uiAmount?: number | null } };
type Parsed = { blockTime?: number | null; meta?: { fee?: number; preTokenBalances?: Bal[]; postTokenBalances?: Bal[] } };

async function chainMoves(address: string) {
  return remember(`moves:${address}`, 20_000, 90_000, async () => {
    const sigs = await askNode("getSignaturesForAddress", [address, { limit: 20 }]);
    const rows = (Array.isArray(sigs.result) ? sigs.result : []) as Array<{ signature?: string; blockTime?: number | null }>;
    const full = await Promise.all(
      rows.slice(0, 12).filter((row) => row.signature).map((row) =>
        askNode("getTransaction", [row.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]).catch(() => null),
      ),
    );
    return rows.slice(0, 12).map((row, i) => ({ signature: row.signature || "", time: row.blockTime || null, tx: (full[i]?.result || null) as Parsed | null }));
  });
}

function deltas(tx: Parsed | null, owner: string): Map<string, number> {
  const out = new Map<string, number>();
  if (!tx) return out;
  const pre = new Map<string, number>();
  const post = new Map<string, number>();
  for (const row of tx.meta?.preTokenBalances || []) {
    if (row.owner === owner && row.mint) pre.set(row.mint, Number(row.uiTokenAmount?.uiAmount) || 0);
  }
  for (const row of tx.meta?.postTokenBalances || []) {
    if (row.owner === owner && row.mint) post.set(row.mint, Number(row.uiTokenAmount?.uiAmount) || 0);
  }
  for (const mint of new Set([...pre.keys(), ...post.keys()])) {
    const delta = (post.get(mint) || 0) - (pre.get(mint) || 0);
    if (Math.abs(delta) > 1e-9) out.set(mint, delta);
  }
  return out;
}

async function barsOf(mint: string, span: string) {
  if (!KEY.test(mint)) throw new Error("Pass the mint.");
  const window = span || "60";
  return remember(`bars:${mint}:${window}`, 30_000, 180_000, async () => {
    const loaded = await loadBars(mint, window);
    const bars = loaded.bars.slice(-120);
    const first = bars[0]?.close || 0;
    const last = bars[bars.length - 1]?.close || 0;
    return {
      mint,
      span: window,
      source: loaded.source,
      change: first > 0 ? ((last - first) / first) * 100 : 0,
      bars: bars.map((bar) => ({ t: bar.time, o: bar.open, h: bar.high, l: bar.low, c: bar.close })),
    };
  });
}

async function poolsOf(mint: string) {
  if (!KEY.test(mint)) throw new Error("Pass the mint.");
  return remember(`pools:${mint}`, 20_000, 120_000, async () => {
    const r = await cachedJson(`https://datapi.jup.ag/v1/pools?assetIds=${mint}`, 20_000);
    const body = r.body as { pools?: Array<{ id?: string; dex?: string; type?: string; liquidity?: number; volume24h?: number; quoteAsset?: string; baseAsset?: { symbol?: string; stats1h?: { buyVolume?: number; sellVolume?: number; buyOrganicVolume?: number; sellOrganicVolume?: number; numTraders?: number; numNetBuyers?: number; priceChange?: number }; stats24h?: { priceChange?: number; buyVolume?: number; sellVolume?: number } } }> } | null;
    const pools = (r.ok && body?.pools ? body.pools : [])
      .filter((row) => row.id)
      .sort((a, b) => (Number(b.liquidity) || 0) - (Number(a.liquidity) || 0))
      .slice(0, 8)
      .map((row) => ({
        id: row.id,
        dex: row.dex || "",
        type: row.type || "",
        liquidity: Number(row.liquidity) || 0,
        volume: Number(row.volume24h) || 0,
        quote: row.quoteAsset || "",
      }));
    const deep = body?.pools?.[0]?.baseAsset;
    const hour = deep?.stats1h;
    const day = deep?.stats24h;
    return {
      mint,
      symbol: deep?.symbol || "",
      pools,
      flow: {
        hour: {
          buy: Number(hour?.buyVolume) || 0,
          sell: Number(hour?.sellVolume) || 0,
          organicBuy: Number(hour?.buyOrganicVolume) || 0,
          organicSell: Number(hour?.sellOrganicVolume) || 0,
          traders: Number(hour?.numTraders) || 0,
          netBuyers: Number(hour?.numNetBuyers) || 0,
          change: Number(hour?.priceChange) || 0,
        },
        day: {
          buy: Number(day?.buyVolume) || 0,
          sell: Number(day?.sellVolume) || 0,
          change: Number(day?.priceChange) || 0,
        },
      },
    };
  });
}

async function bookOf(mint: string) {
  if (!KEY.test(mint)) throw new Error("Pass the mint.");
  return remember(`book:${mint}`, 15_000, 60_000, async () => {
    const book = await readBook(mint);
    return {
      mint: book.mint,
      pool: book.pool,
      dex: book.dex,
      lastPrice: book.lastPrice,
      spread: book.spread,
      bids: book.bids.slice(0, 12),
      asks: book.asks.slice(0, 12),
      prints: book.prints.length,
      note: book.note,
      signs: false,
    };
  });
}

async function launchesOf() {
  return remember("launches", 30_000, 180_000, async () => {
    const r = await cachedJson("https://lite-api.jup.ag/tokens/v2/recent?limit=20", 20_000);
    if (!r.ok || !Array.isArray(r.body)) throw new Error(r.status === 429 ? "retry" : "Launches did not come back.");
    const rows = (r.body as TokenRow[]).slice(0, 16).map((row) => {
      const graded = grade(row.id ? row : null);
      return {
        mint: row.id || "",
        symbol: row.symbol || "",
        name: row.name || "",
        price: Number(row.usdPrice) || 0,
        liquidity: Number(row.liquidity) || 0,
        holders: Number(row.holderCount) || 0,
        grade: graded.letter,
        call: graded.call,
      };
    }).filter((row) => row.mint);
    return { rows };
  });
}

async function basisOf(address: string) {
  if (!KEY.test(address)) throw new Error("Pass an address.");
  const moves = await chainMoves(address);
  const lots = [];
  for (const row of moves) {
    const moved = deltas(row.tx, address);
    const cash = moved.get(USDC) || 0;
    for (const [mint, qty] of moved) {
      if (mint === USDC || mint === USDT) continue;
      if (!(Math.abs(cash) > 0) || Math.sign(cash) === Math.sign(qty)) continue;
      const usd = Math.abs(cash);
      lots.push({
        mint,
        side: qty > 0 ? "buy" : "sell",
        qty: Math.abs(qty),
        usd,
        price: Math.abs(qty) > 0 ? usd / Math.abs(qty) : 0,
        signature: row.signature,
        time: row.time,
      });
    }
  }
  return { address, lots, note: lots.length ? "Price is the USDC on the other side of that transaction. It is not a guess." : "No USDC-paired lot in the last transactions.", signs: false };
}

async function spendOf(address: string, usd: number, cap: number, to: string) {
  if (!KEY.test(address)) throw new Error("Pass an address.");
  if (!(usd > 0)) throw new Error("Pass usd.");
  const limit = cap > 0 ? cap : 100;
  const moves = await chainMoves(address);
  const day = Date.now() / 1000 - 86_400;
  let spent = 0;
  for (const row of moves) {
    if (row.time && row.time < day) continue;
    const cash = deltas(row.tx, address).get(USDC) || 0;
    if (cash < 0) spent += Math.abs(cash);
  }
  const allowedTo = !to || KEY.test(to);
  const allow = allowedTo && spent + usd <= limit;
  return {
    address,
    to: to || "",
    usd,
    cap: limit,
    spentToday: spent,
    remaining: Math.max(0, limit - spent),
    allow,
    why: !allowedTo ? "That destination is not a Solana address." : allow ? "Inside today's USDC out." : "This would pass today's USDC out.",
    signs: false,
  };
}
