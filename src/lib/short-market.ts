import { DERIVS } from "@/lib/deriv-book";
import { hlBook, hlCash, type HlMarket } from "@/lib/hl-book";
import { hlAccount, hlOpen, hlUnify } from "@/lib/hl-sign";
import { hlReady } from "@/lib/hl-ready";
import { buildPerpIncrease, executePerpTx } from "@/lib/jup-venues";
import { openBase } from "@/lib/open-base";
import { openOstiumByName } from "@/lib/ostium-trade";
import { signSerializedTx } from "@/lib/phantom";

export type ShortBook =
  | { kind: "jup"; asset: "SOL" | "ETH" | "BTC"; label: string }
  | { kind: "hl"; symbol: string; label: string }
  | { kind: "ostium"; pair: string; label: string }
  | { kind: "base"; pair: string; label: string };

const ALIAS: Record<string, string> = {
  SPY: "SPX",
  SPYX: "SPX",
  SPX: "SPX",
  US500: "SPX",
  QQQ: "XYZ100",
  QQQX: "XYZ100",
  NDX: "XYZ100",
  NASDAQ: "XYZ100",
  US100: "XYZ100",
  WBTC: "BTC",
  BTCB: "BTC",
  WETH: "ETH",
  WSOL: "SOL",
  GOLD: "GOLD",
  XAU: "GOLD",
  XAUUSD: "GOLD",
  SILVER: "SILVER",
  XAG: "SILVER",
  OIL: "WTI",
  USOIL: "WTI",
  CL: "WTI",
  ANTHROPIC: "ANTHROPIC",
  ANT: "ANTHROPIC",
  OPENAI: "OPENAI",
  SPACEX: "SPACEX",
  SHEIN: "SHEIN",
  UNITREE: "UNITREE",
  GOOGL: "GOOG",
};

const HL = new Set([
  "NVDA", "AAPL", "TSLA", "MSFT", "AMZN", "META", "GOOG", "NFLX", "AMD", "AVGO", "COIN", "PLTR", "HYG", "TLT",
  "GOLD", "SILVER", "WTI", "SPX", "XYZ100", "ANTHROPIC", "OPENAI", "SPACEX", "SHEIN", "UNITREE",
]);

function namesFor(symbol: string): string[] {
  const raw = symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const names = raw.endsWith("X") && raw.length > 2 ? [raw, raw.slice(0, -1)] : [raw];
  const aliased = names.flatMap((name) => (ALIAS[name] ? [name, ALIAS[name]] : [name]));
  return [...new Set(aliased)];
}

function deriv(name: string) {
  return DERIVS.find((row) => row.base.toUpperCase() === name);
}

/** Where a market short actually signs. Null means there is no short, and a token sale is not one. */
export function shortBook(symbol: string): ShortBook | null {
  const names = namesFor(symbol);
  for (const name of names) {
    if (name === "SOL" || name === "ETH" || name === "BTC") return { kind: "jup", asset: name, label: `${name} perpetual` };
  }
  for (const name of names) {
    if (HL.has(name)) return { kind: "hl", symbol: name, label: "Hyperliquid" };
  }
  for (const name of names) {
    const hit = deriv(name);
    if (hit?.ostium) return { kind: "ostium", pair: hit.ostium, label: hit.ostium };
    if (hit?.avantis) return { kind: "base", pair: hit.avantis, label: hit.avantis };
  }
  return null;
}

function pickHl(markets: HlMarket[], symbol: string): HlMarket | null {
  const name = symbol.toUpperCase();
  const labeled = markets.filter((row) => row.label.toUpperCase() === name);
  if (labeled.length) return labeled.slice().sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))[0];
  const company = markets.filter((row) => row.company.toUpperCase() === name);
  const share = company.find((row) => row.unit === "share") ?? company[0];
  if (share) return share;
  return markets.find((row) => row.id.toUpperCase().endsWith(`:${name}`)) ?? null;
}

async function ostiumMid(pair: string): Promise<number> {
  const res = await fetch("https://builder.prod.bedrock.ostium.io/v1/prices", { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error("Ostium did not print a price.");
  const body = (await res.json()) as { prices?: Array<{ pair?: string; mid?: number }> };
  const mid = body.prices?.find((row) => row.pair === pair)?.mid;
  if (!(mid && mid > 0)) throw new Error(`${pair} has no price, so nothing was signed.`);
  return mid;
}

async function signOstium(pair: string, usd: number, leverage: number): Promise<{ id: string; where: string }> {
  const price = await ostiumMid(pair);
  const hash = await openOstiumByName({ pair, side: "short", collateral: usd, leverage, price });
  return { id: hash, where: "Ostium" };
}

async function signHl(symbol: string, usd: number, leverage: number): Promise<{ id: string; where: string } | null> {
  const markets = await hlBook();
  const hit = pickHl(markets, symbol);
  if (!hit || !(hit.mark > 0)) return null;
  const address = await hlAccount();
  const purse = await hlCash({ data: { user: address } });
  const gate = hlReady(purse.perp, purse.spot, usd);
  if (gate === "empty") {
    throw new Error(`The trading account has $${purse.perp.toFixed(2)}. Spot USDC on Hyperliquid is $${purse.spot.toFixed(2)}. This short needs $${usd.toFixed(2)} there. Move it from Portfolio. Nothing was signed.`);
  }
  if (gate === "move") {
    throw new Error(`Spot on the Ethereum account can cover $${usd.toFixed(2)}, but the trading account has $${purse.perp.toFixed(2)}. Move it from Portfolio. Nothing was signed.`);
  }
  if (hit.dex && purse.abstraction !== "unifiedAccount" && purse.abstraction !== "portfolioMargin") await hlUnify(address);
  const lev = Math.min(Math.max(1, Math.round(leverage)), hit.maxLeverage);
  const done = await hlOpen({ asset: hit.asset, side: "short", margin: usd, leverage: lev, mark: hit.mark, szDecimals: hit.szDecimals });
  return { id: done.oid, where: "Hyperliquid" };
}

export async function signMarketShort(input: {
  book: ShortBook;
  usd: number;
  owner: string;
  trader: string;
  leverage?: number;
}): Promise<{ id: string; where: string }> {
  if (!(input.usd >= 10)) throw new Error("A short needs at least $10 of collateral.");
  const leverage = input.leverage && input.leverage >= 1 ? input.leverage : 2;
  if (input.book.kind === "jup") {
    const built = await buildPerpIncrease({
      data: { owner: input.owner, asset: input.book.asset, side: "short", usd: input.usd, leverage: Math.min(20, Math.max(1.1, leverage)) },
    });
    const signed = await signSerializedTx(built.tx);
    const done = await executePerpTx({ data: { action: "increase-position", serializedTxBase64: signed } });
    return { id: done.txid, where: "Jupiter" };
  }
  if (input.book.kind === "hl") {
    const done = await signHl(input.book.symbol, input.usd, leverage);
    if (done) return done;
    const next = deriv(input.book.symbol);
    if (next?.ostium) return signOstium(next.ostium, input.usd, leverage);
    throw new Error(`${input.book.symbol} is not on the Hyperliquid book, so nothing was signed.`);
  }
  if (input.book.kind === "ostium") return signOstium(input.book.pair, input.usd, leverage);
  const opened = await openBase({ trader: input.trader, pair: input.book.pair, side: "short", usd: input.usd });
  return { id: opened.hash, where: "Base" };
}
