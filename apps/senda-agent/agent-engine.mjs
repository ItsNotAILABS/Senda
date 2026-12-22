import {
  TOOLS,
  callTool,
  buildOrderIntent,
  paperSimulateOrder,
  marketSnapshot,
  walletAccount,
  researchStatus,
} from "../../mcp/tools.mjs";
import { getAlwaysOnResearch } from "./research-service.mjs";

const SOL_ADDR_RE = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/;
const USD_RE = /\$?(\d+(?:\.\d+)?)\s*(?:usd|usdc|dollars?)?/i;

function extractSymbol(text) {
  const known = ["SOL", "OPENAI", "ANTHROPIC", "SPACEX", "ANDURIL", "KALSHI", "NEURALINK", "FIGUREAI", "POLYMARKET", "ETH", "WETH", "BTC", "WBTC", "CBBTC", "JUP", "BONK", "WIF", "ARB", "OP", "LINK", "UNI", "AAVE", "BNB", "AVAX"];
  const upper = text.toUpperCase();
  for (const sym of known) {
    if (new RegExp("\\b" + sym + "\\b").test(upper)) return sym;
  }
  const m = text.match(/\b([A-Z]{2,10})\b/);
  if (m && !["BUY", "SELL", "QUOTE", "PAPER", "INTENT", "ORDER", "WALLET", "SHOW", "CHECK", "USD", "USDC", "MCP"].includes(m[1])) {
    return m[1];
  }
  return null;
}

function extractUsd(text, fallback = 100) {
  const dollarFirst = text.match(/\$(\d+(?:\.\d+)?)/);
  if (dollarFirst) return Number(dollarFirst[1]);
  const m = text.match(/\b(\d+(?:\.\d+)?)\b/);
  if (m) return Number(m[1]);
  return fallback;
}

function extractSide(text) {
  return /\bsell\b|\bshort\b/i.test(text) ? "sell" : "buy";
}

export async function runAgentTurn(rawMessage, context = {}) {
  const message = String(rawMessage || "").trim();
  if (!message) {
    return {
      reply: "Ask me to inspect live markets, quote a swap, simulate a paper trade, build an unsigned order intent, or read a public Solana wallet.",
      toolCalls: [],
      mode: "paper_and_quote_only",
    };
  }

  const lower = message.toLowerCase();
  const selectedSymbol = context.selectedSymbol || extractSymbol(message) || "SOL";
  const walletCtx = context.wallet || null;
  const toolCalls = [];

  async function invoke(name, args = {}) {
    const started = Date.now();
    try {
      const data = await callTool(name, args);
      toolCalls.push({ name, args, ok: true, ms: Date.now() - started, data });
      return { ok: true, data };
    } catch (err) {
      const error = err instanceof Error ? err.message : "Tool failed.";
      toolCalls.push({ name, args, ok: false, ms: Date.now() - started, error });
      return { ok: false, error };
    }
  }

  // 1. Help / MCP tools listing
  if (lower === "/help" || lower === "/mcp" || /\bmcp\b|\btools\b|\bexternal agent/i.test(lower)) {
    const r = await invoke("rules");
    return {
      reply: "Senda exposes " + TOOLS.length + " non-custodial MCP tools over stdio (`node mcp/server.mjs`) and HTTP (`GET/POST /api/agent`). External agents can read markets, inspect wallets, simulate paper fills, and build unsigned order intents. The owner wallet always signs.",
      toolCalls,
      card: {
        type: "mcp_catalog",
        tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
        rules: r.ok ? r.data : null,
      },
      mode: "paper_and_quote_only",
    };
  }

  // 2. Rules / custody policy
  if (lower === "/rules" || /\brules\b|\bcustody\b|\bspend cap|\blimit/i.test(lower)) {
    const [r, lim] = await Promise.all([invoke("rules"), invoke("spend_limits")]);
    return {
      reply: "Senda is strictly non-custodial. Agents can read, quote, simulate paper fills, and build unsigned order intents up to the $5,000 cap, but they can never sign or hold keys.",
      toolCalls,
      card: { type: "rules", rules: r.data || null, limits: lim.data || null },
      mode: "paper_and_quote_only",
    };
  }

  // 3. Research / news status
  if (lower.startsWith("/research") || /\bresearch\b|\bnews\b|\bheadline|\bkalshi|\bparralax/i.test(lower)) {
    const status = researchStatus();
    toolCalls.push({ name: "research_status", args: {}, ok: true, ms: 1, data: status });
    const feed = await getAlwaysOnResearch(extractSymbol(message) || "");
    const configured = status.providers.filter((p) => p.id !== "public_market_tape" && p.configured);
    return {
      reply: configured.length
        ? "External research providers are active alongside the live PreStocks and chain tape."
        : "External web/news research providers (PARRALAX Research Swarm and Senda Event Intelligence) are not configured on this instance. Showing live public market-tape metrics only — no headlines invented.",
      toolCalls,
      card: { type: "research", feed },
      mode: "paper_and_quote_only",
    };
  }

  // 4. Wallet inspection
  if (lower.startsWith("/wallet") || /\bwallet\b|\bbalance\b|\bholdings\b|\bportfolio\b/i.test(lower)) {
    const addr = (message.match(SOL_ADDR_RE)?.[0]) || walletCtx;
    if (!addr) {
      return {
        reply: "Paste a public Solana wallet address (e.g. `/wallet <address>`) or attach one in the top bar to inspect live SOL, USDC, and SPL token balances. Senda never asks for a private key.",
        toolCalls,
        mode: "paper_and_quote_only",
      };
    }
    const res = await invoke("wallet_account", { address: addr });
    if (!res.ok) {
      return { reply: "Could not read wallet " + addr + ": " + res.error, toolCalls, mode: "paper_and_quote_only" };
    }
    return {
      reply: "Read public wallet " + addr.slice(0, 6) + "..." + addr.slice(-4) + " directly from Solana RPC. SOL: " + res.data.sol.toFixed(4) + ", USDC: $" + res.data.usdc.toFixed(2) + ", marked total: $" + res.data.totalMarkedUsd.toFixed(2) + ".",
      toolCalls,
      card: { type: "wallet", wallet: res.data },
      mode: "paper_and_quote_only",
    };
  }

  // 5. Build unsigned order intent
  if (lower.startsWith("/intent") || /\bintent\b|\bsign\b|\bhandoff\b/i.test(lower)) {
    const sym = extractSymbol(message) || selectedSymbol;
    const side = extractSide(message);
    const usd = extractUsd(message, 100);
    const started = Date.now();
    try {
      const intent = await buildOrderIntent({ symbol: sym, side, usd, wallet: walletCtx || undefined, mode: "sign_intent" });
      toolCalls.push({ name: "build_order_intent", args: { symbol: sym, side, usd, mode: "sign_intent" }, ok: true, ms: Date.now() - started, data: intent });
      return {
        reply: "Built unsigned order intent " + intent.intentId + " to " + side.toUpperCase() + " $" + usd + " of " + intent.symbol + " via " + intent.venue.toUpperCase() + ". No transaction was signed or sent — hand this to the owner wallet for signature.",
        toolCalls,
        card: { type: "order_intent", intent },
        mode: "paper_and_quote_only",
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : "Could not build intent.";
      toolCalls.push({ name: "build_order_intent", args: { symbol: sym, side, usd }, ok: false, ms: Date.now() - started, error });
      return { reply: "Order intent refused: " + error, toolCalls, mode: "paper_and_quote_only" };
    }
  }

  // 6. Paper trade simulation
  if (lower.startsWith("/paper") || /\bpaper\b|\bsimulate\b|\btest trade\b/i.test(lower)) {
    const sym = extractSymbol(message) || selectedSymbol;
    const side = extractSide(message);
    const usd = extractUsd(message, 250);
    const started = Date.now();
    try {
      const fill = await paperSimulateOrder({ symbol: sym, side, usd, stopLossPct: 2.5, takeProfitPct: 6 });
      toolCalls.push({ name: "paper_simulate_order", args: { symbol: sym, side, usd, stopLossPct: 2.5, takeProfitPct: 6 }, ok: true, ms: Date.now() - started, data: fill });
      return {
        reply: "Simulated PAPER " + side.toUpperCase() + " of $" + usd + " " + fill.symbol + " at $" + fill.entryPriceUsd + " (" + fill.quantity.toFixed(6) + " units, 2 bps agent fee $" + fill.feeUsd + "). Zero real funds touched.",
        toolCalls,
        card: { type: "paper_fill", fill },
        mode: "paper_and_quote_only",
      };
    } catch (err) {
      const error = err instanceof Error ? err.message : "Simulation failed.";
      toolCalls.push({ name: "paper_simulate_order", args: { symbol: sym, side, usd }, ok: false, ms: Date.now() - started, error });
      return { reply: "Paper simulation failed: " + error, toolCalls, mode: "paper_and_quote_only" };
    }
  }

  // 7. Live swap quote
  if (lower.startsWith("/quote") || /\bquote\b|\bbuy\b|\bsell\b|\bswap\b/i.test(lower)) {
    const sym = extractSymbol(message) || selectedSymbol;
    const side = extractSide(message);
    const usd = extractUsd(message, 100);
    const snap = await marketSnapshot({ query: sym });
    toolCalls.push({ name: "market_snapshot", args: { query: sym }, ok: snap.found, ms: 0, data: snap });
    if (!snap.found || !snap.signable) {
      return {
        reply: snap.found ? snap.symbol + " is price-only on Senda and cannot be quoted for signing." : "Could not find " + sym + " on Senda books.",
        toolCalls,
        card: { type: "snapshot", snapshot: snap },
        mode: "paper_and_quote_only",
      };
    }
    if (snap.venue === "jupiter" && snap.mint) {
      const q = await invoke("quote_swap", { mint: snap.mint, usd, side });
      if (!q.ok) return { reply: "Live Jupiter quote unavailable for " + snap.symbol + ": " + q.error, toolCalls, mode: "paper_and_quote_only" };
      return {
        reply: "Live Jupiter quote (" + side.toUpperCase() + " $" + usd + " " + snap.symbol + "): out " + Number(q.data.out).toFixed(6) + ", price impact " + (q.data.priceImpactPct ?? "0") + "%, offered: " + (q.data.offered ? "yes" : "no") + ". Quote-only — wallet still has to sign.",
        toolCalls,
        card: { type: "quote", symbol: snap.symbol, venue: "jupiter", quote: q.data },
        mode: "paper_and_quote_only",
      };
    }
    if (snap.venue === "lifi" && snap.tape) {
      const q = await invoke("quote_evm", { tape: snap.tape, usd, side });
      if (!q.ok) return { reply: "Live LI.FI quote unavailable for " + snap.symbol + ": " + q.error, toolCalls, mode: "paper_and_quote_only" };
      return {
        reply: "Live LI.FI quote (" + side.toUpperCase() + " $" + usd + " " + snap.symbol + " on " + snap.chain + "): toAmountUSD $" + q.data.toAmountUSD + ". Quote-only — wallet still has to sign.",
        toolCalls,
        card: { type: "quote", symbol: snap.symbol, venue: "lifi", quote: q.data },
        mode: "paper_and_quote_only",
      };
    }
  }

  // 8. PreStocks prints
  if (lower.startsWith("/prints") || /\bprestock|\bpre-ipo|\bprints\b|\bopenai|\bspacex|\banthropic/i.test(lower)) {
    const res = await invoke("list_prints");
    if (!res.ok) return { reply: "PreStocks feed unavailable right now: " + res.error, toolCalls, mode: "paper_and_quote_only" };
    return {
      reply: "Fetched " + res.data.prints.length + " live PreStock prints from prestocks.com. These are live token prints, not shares.",
      toolCalls,
      card: { type: "prints", prints: res.data.prints.slice(0, 10) },
      mode: "paper_and_quote_only",
    };
  }

  // 9. Chain tape / market scan
  if (lower.startsWith("/tape") || /\btape\b|\bmarket|\bscan\b|\bprice/i.test(lower)) {
    const sym = extractSymbol(message);
    if (sym && !/\bscan\b|\btape\b|\bmarkets\b/i.test(lower)) {
      const snap = await invoke("market_snapshot", { query: sym });
      if (snap.ok && snap.data.found) {
        return {
          reply: snap.data.symbol + " (" + snap.data.kind + ") — live price " + (snap.data.priceUsd != null ? "$" + snap.data.priceUsd : "unavailable") + ", venue: " + snap.data.venue + ".",
          toolCalls,
          card: { type: "snapshot", snapshot: snap.data },
          mode: "paper_and_quote_only",
        };
      }
    }
    const [tapeRes, printsRes] = await Promise.all([invoke("chain_tape"), invoke("list_prints")]);
    return {
      reply: "Live Senda tape synced: " + (tapeRes.ok ? tapeRes.data.rows.length : 0) + " chain markets and " + (printsRes.ok ? printsRes.data.prints.length : 0) + " PreStock prints.",
      toolCalls,
      card: {
        type: "tape",
        rows: tapeRes.ok ? tapeRes.data.rows.slice(0, 12) : [],
        prints: printsRes.ok ? printsRes.data.prints.slice(0, 8) : [],
      },
      mode: "paper_and_quote_only",
    };
  }

  // Default: market snapshot for mentioned symbol or guidance
  const sym = extractSymbol(message);
  if (sym) {
    const snap = await invoke("market_snapshot", { query: sym });
    if (snap.ok && snap.data.found) {
      return {
        reply: "Looked up " + snap.data.symbol + " on Senda (" + snap.data.venue + "). Use the right-side Execution Desk or ask me to quote, paper-simulate, or build an unsigned order intent.",
        toolCalls,
        card: { type: "snapshot", snapshot: snap.data },
        mode: "paper_and_quote_only",
      };
    }
  }

  return {
    reply: "I am the Senda Agent Desk (Paper & Quote-Only). Try: `Scan live tape`, `Quote $250 SOL buy`, `Simulate $500 paper buy SOL`, `Build unsigned intent $150 OPENAI`, `Research status`, or `Show MCP tools`.",
    toolCalls,
    mode: "paper_and_quote_only",
  };
}
