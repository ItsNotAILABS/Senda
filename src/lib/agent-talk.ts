/** One desk, one conversation. Tools read and queue. Nothing here signs. */

import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { parsePlay } from "@/lib/playbook";
import { parsePay, type CryptoSend } from "@/lib/agent-pay";
import { parseSpawn } from "@/lib/agent-spawn";
import { CAP_MAX, CAP_SET_MIN, pocketAsk, pocketName, sampleTradable } from "@/lib/desk-protocol";
import { loadBars } from "@/lib/print-bars";
import { barSpan, pullback } from "@/lib/trade-algo";
import { UNIVERSE } from "@/lib/universe";
import { turnUsd } from "@/lib/agent-cost";

const BookRow = z.object({
  symbol: z.string().min(1).max(16),
  last: z.number(),
  premium: z.number().nullable(),
  change24h: z.number().nullable(),
  liquidity: z.number().optional(),
  mint: z.string().min(32).max(48).optional(),
});

const OFFERED = new Set(["grok-4.3", "grok-4.20-0309-non-reasoning", "grok-4.5", "grok-4.20-0309-reasoning", "grok-4.6", "grok-4.7"]);

const Lane = z.object({
  provider: z.enum(["senda", "own"]),
  model: z.string().max(64).optional(),
  base: z.string().max(180).optional(),
  key: z.string().max(400).optional(),
});

const Ask = z.object({
  text: z.string().min(1).max(800),
  cap: z.number().min(1).max(5000),
  book: z.array(BookRow).max(24),
  agents: z.array(z.object({ name: z.string().max(40), purpose: z.string().max(180) })).max(8),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(800) })).max(10),
  lane: Lane.optional(),
  seat: z.object({ name: z.string().max(40), purpose: z.string().max(400), kind: z.string().max(24) }).optional(),
  holdings: z.array(z.object({ symbol: z.string().max(16), usd: z.number() })).max(16).optional(),
  pockets: z.array(z.object({ name: z.string().max(40), ccy: z.string().max(8), balance: z.number() })).max(16).optional(),
  harness: z.string().max(180).optional(),
  owner: z.string().max(64).optional(),
});

type Book = z.infer<typeof BookRow>;
type Proposal = { symbol: string; side: "buy" | "sell" | "send"; usd: number; why: string; to?: string; kind?: CryptoSend["kind"]; amount?: number; mint?: string; decimals?: number };
export type DeskAct = { do: "pocket"; name: string; ccy: "USD" } | { do: "cap"; usd: number } | { do: "agent"; name: string; purpose: string };
type Trace = { tool: string; detail: string };
type Holding = { symbol: string; usd: number };
type PocketRow = { name: string; ccy: string; balance: number };
type DeskNow = { holdings: Holding[]; pockets: PocketRow[] };
const EMPTY_NOW: DeskNow = { holdings: [], pockets: [] };

export type DeskStrategy = {
  name: string;
  symbol: string;
  side: "buy" | "sell";
  usd: number;
  thesis: string;
  rule: string;
  mint: string;
  sim: {
    trades: number;
    winRate: number;
    expectancyR: number;
    profitFactor: number;
    maxDdR: number;
    tradable: boolean;
    span: string;
  } | null;
};

const DESKS = [
  "Book: last price and premium. Never invent a print.",
  "Pockets: named cash on this phone. Open one when they say to. It does not move chain USDC.",
  "Cap: the send limit. Change it only when they name the number.",
  "Park: a second address. You do not spend it.",
  "Sleeve: wraps USDC. The tokens stay in the wallet.",
  "Coffer: holds the key and the nest. You never see the key.",
  "Trade or send: only when they name the symbol or the address and tell you to buy, sell, or send, with a size.",
].join(" ");

function money(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(3)}`;
}

function prem(p: number | null): string {
  if (p == null || !Number.isFinite(p)) return "no mark on it";
  const pct = `${p >= 0 ? "+" : ""}${(p * 100).toFixed(1)}%`;
  return `${pct} versus the mark`;
}

function findName(book: Book[], symbol: string): Book | undefined {
  const want = symbol.trim().toLowerCase();
  return book.find((row) => row.symbol.toLowerCase() === want);
}

function dollarsOf(text: string): number | null {
  const m = text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mentioned(text: string, book: Book[]): Book | undefined {
  const lower = text.toLowerCase();
  return book.find((row) => lower.includes(row.symbol.toLowerCase()));
}

function readAddress(text: string): string | null {
  const hit = text.match(/\b([1-9A-HJ-NP-Za-km-z]{32,44})\b/);
  if (!hit) return null;
  try {
    return new PublicKey(hit[1]).toBase58();
  } catch {
    return null;
  }
}

function fitSize(usd: number, cap: number, liquidity?: number): { ok: true; usd: number; note: string } | { ok: false; line: string } {
  if (!(usd > 0)) return { ok: false, line: "No size. Nothing queued." };
  if (usd > cap) return { ok: false, line: `$${usd} is over the $${cap} cap. Nothing queued.` };
  if (liquidity && liquidity > 0) {
    const room = Math.floor(liquidity * 0.02 * 100) / 100;
    if (room < 1) return { ok: false, line: `That pool is ${money(liquidity)}. Two percent of it is under $1, so nothing is queued.` };
    if (usd > room) return { ok: true, usd: room, note: ` Cut from $${usd} to $${room}, two percent of the pool.` };
  }
  return { ok: true, usd, note: "" };
}

export function deskRead(text: string, book: Book[], cap: number, agents: { name: string; purpose: string }[], now: DeskNow = EMPTY_NOW) {
  return localTalk(text, book, cap, agents, now);
}

function localTalk(text: string, book: Book[], cap: number, agents: { name: string; purpose: string }[], now: DeskNow): { text: string; trace: Trace[]; proposal: Proposal | null; act?: DeskAct | null } {
  void agents;
  const trace: Trace[] = [];
  const spawn = parseSpawn(text);
  if (spawn) {
    trace.push({ tool: "Sub-agent", detail: spawn.name });
    return {
      text: `Made ${spawn.name}. It is on Agents, with that job, and it already ran. It cannot sign.`,
      trace,
      proposal: null,
      act: { do: "agent", name: spawn.name, purpose: spawn.purpose },
    };
  }
  const name = mentioned(text, book);
  const size = dollarsOf(text);
  const sell = /\b(sell|short)\b/i.test(text);
  const buy = /\b(buy|long)\b/i.test(text);
  if (/\b(send|pay|transfer)\b/i.test(text)) {
    const pay = parsePay(text, { them: "", bag: book.map((row) => ({ symbol: row.symbol, mint: "", decimals: row.symbol === "SOL" ? 9 : 0, ui: null, last: row.last })), cap });
    trace.push({ tool: "Send", detail: pay && !("error" in pay) ? `${pay.amount} ${pay.symbol}` : "Refused" });
    if (!pay || "error" in pay) return { text: pay && "error" in pay ? pay.error : "Name the asset and the address.", trace, proposal: null };
    return {
      text: `Queued ${pay.amount} ${pay.symbol} to ${pay.to.slice(0, 4)}…${pay.to.slice(-4)}. I did not send it.`,
      trace,
      proposal: { symbol: pay.symbol, side: "send", usd: pay.usd || pay.amount, why: pay.why, to: pay.to, kind: pay.kind, amount: pay.amount, mint: pay.mint, decimals: pay.decimals },
    };
  }
  if (/\b(wallet|nightly|coin98|terminal|market order|limit order)\b/i.test(text)) {
    trace.push({ tool: "Wallets", detail: "Market signs, limit rests" });
    return {
      text: "The terminal signs in the wallet already connected. That row is Phantom, Solflare, Backpack, Nightly, Coin98, and the others installed in the browser. Market and TWAP sign now. A limit or a stop rests on Jupiter at the price in the box. I can queue a name under the cap. I still don't sign.",
      trace,
      proposal: null,
    };
  }
  if (/\bcash\b|moneygram|pickup/i.test(text)) {
    trace.push({ tool: "Cash", detail: "MoneyGram, person signs" });
    return {
      text: "Cash is on Pay. USDC leaves Phantom, Solflare, or Backpack inside MoneyGram's quote. I can point you there. I can't sign it, and I won't invent a pickup code.",
      trace,
      proposal: null,
    };
  }
  if (/\bvault\b|\bpark\b/i.test(text)) {
    trace.push({ tool: "Vault", detail: "A second address. Not a trade." });
    return { text: "The vault is a second address. A swap from it is refused. Park sends USDC or SOL there. You sign. I don't.", trace, proposal: null };
  }
  if (/\bpocket\b/i.test(text)) {
    const ask = pocketAsk(text);
    trace.push({ tool: "Pockets", detail: ask?.name || "Named cash" });
    if (ask) {
      return {
        text: `Opened ${ask.name}. It holds Senda cash on this phone. It does not move USDC on the chain.`,
        trace,
        proposal: null,
        act: { do: "pocket", name: ask.name, ccy: "USD" },
      };
    }
    const list = now.pockets.length ? now.pockets.map((row) => `${row.name} ${row.balance} ${row.ccy}`).join(", ") : "none open";
    return { text: `Pockets are named cash on this phone. Open now: ${list}. Say open a pocket called rent and I will.`, trace, proposal: null };
  }
  if (/\b(coffer|spend nest)\b/i.test(text)) {
    trace.push({ tool: "Coffer", detail: "Key stays there" });
    return { text: "Coffer holds the key and the nest. Trading, transfers, bank, and neobank sit under the limit. I cannot see the key. The addresses are on Portfolio, Coffer.", trace, proposal: null };
  }
  if (/\b(sleeve|wrap usdc|unwrap)\b/i.test(text)) {
    trace.push({ tool: "Sleeve", detail: "USDC stays in the wallet" });
    return { text: "The cash sleeve marks USDC as held. The tokens do not leave the wallet. That is the Cash sleeve tab.", trace, proposal: null };
  }
  if (/\b(cap|limit)\b/i.test(text) && /\b(set|raise|change|make|put)\b/i.test(text)) {
    const raw = dollarsOf(text) ?? Number(text.match(/\b(\d{2,5})\b/)?.[1]);
    if (raw >= CAP_SET_MIN && raw <= CAP_MAX) {
      trace.push({ tool: "Cap", detail: `$${raw}` });
      return { text: `Send cap is $${raw}. Sends stop there. I did not sign anything.`, trace, proposal: null, act: { do: "cap", usd: raw } };
    }
  }
  if (/\b(holdings|portfolio|what do i hold|what am i holding|my account)\b/i.test(text)) {
    trace.push({ tool: "Account", detail: now.holdings.length ? `${now.holdings.length} names` : "No snapshot" });
    if (!now.holdings.length) return { text: "I don't have this wallet's balances on this turn. Portfolio reads the address. I won't invent one.", trace, proposal: null };
    return { text: `Last read: ${now.holdings.slice(0, 6).map((row) => `${row.symbol} ${money(row.usd)}`).join(", ")}.`, trace, proposal: null };
  }
  if (/\balert\b/i.test(text)) {
    trace.push({ tool: "Alerts", detail: "Price, percent, or quantity" });
    return { text: "Alerts sit on the ticket. A price, a percent, or a quantity. They fire while that tab is open. I can't arm one from this chat.", trace, proposal: null };
  }
  if (/\bpeso\b|\bmexico\b|\bbitso\b|\bspei\b|\bbrazil\b|\bpix\b/i.test(text)) {
    trace.push({ tool: "International", detail: "USDC signed here. The bank stays there." });
    return { text: "Mexico is a USDC send to the Solana address Bitso shows, quoted in pesos. SPEI stays in Bitso. Brazil, Guatemala, El Salvador, Colombia, Argentina, and Peru are on the house corridors. You still sign USDC.", trace, proposal: null };
  }
  if (/\bnigeria\b|\bnaira\b/i.test(text)) {
    trace.push({ tool: "International", detail: "Nigeria book" });
    return { text: "Nigeria cash-out is the second book, not World. You sign USDC. The Nigeria book posts naira to a 10-digit account. OPay, PalmPay, Kuda, and Moniepoint are names on that account. It does not call NIP. cNGN is still a token swap.", trace, proposal: null };
  }
  if (/\brent\b|empty account/i.test(text)) {
    trace.push({ tool: "Rent", detail: "Empty accounts only" });
    return { text: "Empty token accounts are on the wallet card. Close empty returns that SOL. You sign. An account that still holds tokens stays.", trace, proposal: null };
  }
  if (name && (buy || sell)) {
    const side = sell && !buy ? "sell" : "buy";
    const fit = fitSize(size ?? Math.min(25, cap), cap, name.liquidity);
    trace.push({ tool: "Book", detail: `${name.symbol} ${money(name.last)}` });
    if (!fit.ok) return { text: fit.line, trace, proposal: null };
    trace.push({ tool: "Queue", detail: `${side} ${name.symbol} $${fit.usd} · cap $${cap}` });
    return {
      text: `${name.symbol} is ${money(name.last)}, ${prem(name.premium)}. I queued a ${side} for $${fit.usd}.${fit.note} That's under your $${cap} cap. I didn't sign it.`,
      trace,
      proposal: { symbol: name.symbol, side, usd: fit.usd, why: `${name.symbol} ${prem(name.premium)}.` },
    };
  }
  if (name) {
    trace.push({ tool: "Book", detail: `${name.symbol} ${money(name.last)} ${prem(name.premium)}` });
    const day = name.change24h == null ? "" : ` Day is ${name.change24h >= 0 ? "+" : ""}${name.change24h.toFixed(1)}%.`;
    return {
      text: `${name.symbol} is ${money(name.last)}, ${prem(name.premium)}.${day} I can queue a buy or a sell under $${cap}. You'd still sign.`,
      trace,
      proposal: null,
    };
  }
  if (/\bcap\b|\bpromise\b/i.test(text)) {
    trace.push({ tool: "Cap", detail: `$${cap}` });
    return { text: `Your cap is $${cap}. I can queue under that. I can't raise it, and I can't sign.`, trace, proposal: null };
  }
  const play = parsePlay(text, book.map((row) => row.symbol));
  if (!("error" in play)) {
    trace.push({ tool: "Play", detail: `${play.side} ${play.symbol}` });
    return {
      text: `${play.side === "buy" ? "Buy" : "Sell"} ${play.symbol} when that bar is ${play.direction} ${play.changePct}%. Size $${play.usd}. That's a play, not a fill. Phantom still signs.`,
      trace,
      proposal: null,
    };
  }
  trace.push({ tool: "Desk", detail: "No model on this call" });
  return {
    text: `Say a name on the book, or tell me to queue a buy under $${cap}. I can also take a job: the book, a post, a decision, a trip, a portfolio. I won't invent a price, and I won't sign.`,
    trace,
    proposal: null,
  };
}

const TOOLS = [
  {
    type: "function",
    function: {
      name: "read_book",
      description: "Read last price and premium versus the mark. Pass a symbol, or omit it to get the names that are at least 2% off.",
      parameters: { type: "object", properties: { symbol: { type: "string" } } },
    },
  },
  {
    type: "function",
    function: {
      name: "read_cap",
      description: "Read the user's spend cap in USD. A queue cannot exceed it.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "harness",
      description: "The live Senda harness. The same door an outside agent uses. Call desk first if you do not know whether a mission is open. tray_cards is the light tray with stars. pool_cards needs a mint and still needs a signature to swap. post_card puts one card on that tray: pass title and value. post_game puts a game on the harbor: title, line, and an https href. If they say make a game and launch it, call post_game with those three. Do not invent a program id. If there is no https link, say so and stop. list_games reads that harbor. Do not paste a card back as a paragraph. quote before any trade. queue_trade only when they asked to queue and list_missions returned an open id. check_coin before you describe a mint. link finds a file through orb-links: pass path or a token, and say FRESH, STALE, MISSING, or UNKNOWN. Do not guess a file path. discover and list_names read the catalog. short_book says if a short exists. Do not invent a fill. If this returns an error, say the error and stop.",
      parameters: {
        type: "object",
        properties: {
          method: { type: "string", enum: ["desk", "list_names", "list_strategies", "list_missions", "quote", "queue_trade", "queue_batch", "check_coin", "discover", "screen", "short_book", "track", "list_trackers", "open_mission", "wire", "tape", "receipts", "inspect", "where", "link", "tray_cards", "pool_cards", "post_card", "star_card", "list_games", "post_game"] },
          symbol: { type: "string" },
          mint: { type: "string" },
          id: { type: "string" },
          title: { type: "string" },
          value: { type: "string" },
          sub: { type: "string" },
          href: { type: "string" },
          line: { type: "string" },
          model: { type: "string" },
          query: { type: "string" },
          path: { type: "string" },
          token: { type: "string" },
          usd: { type: "number" },
          side: { type: "string", enum: ["buy", "sell"] },
          missionId: { type: "string" },
          strategyId: { type: "string" },
          bankrollUsd: { type: "number" },
          aimUsd: { type: "number" },
          why: { type: "string" },
          thesis: { type: "string" },
        },
        required: ["method"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "draft_play",
      description: "Turn one sentence into a play. Does not fill.",
      parameters: { type: "object", properties: { sentence: { type: "string" } }, required: ["sentence"] },
    },
  },
  {
    type: "function",
    function: {
      name: "read_account",
      description: "Read pockets on this phone and any wallet snapshot passed this turn. Do not invent a balance.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "open_pocket",
      description: "Open a named cash pocket on this phone. Does not move chain USDC. Use when they tell you to open, make, or start a pocket and they named it.",
      parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
    },
  },
  {
    type: "function",
    function: {
      name: "set_cap",
      description: "Set the send cap in USD, between 25 and 5000, only when they asked to change it and named the number.",
      parameters: { type: "object", properties: { usd: { type: "number" } }, required: ["usd"] },
    },
  },
  {
    type: "function",
    function: {
      name: "list_desks",
      description: "What is already built and which one matches what they just said.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_send",
      description: "Queue SOL, USDC, or a named token to a Solana address. Does not send. Phantom signs later. USDC uses usd. SOL and other tokens use amount and symbol.",
      parameters: {
        type: "object",
        properties: {
          usd: { type: "number" },
          amount: { type: "number" },
          symbol: { type: "string" },
          to: { type: "string" },
        },
        required: ["to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "propose_trade",
      description: "Queue one buy or sell under the cap. Does not sign and does not send.",
      parameters: {
        type: "object",
        properties: {
          symbol: { type: "string" },
          side: { type: "string", enum: ["buy", "sell"] },
          usd: { type: "number" },
          why: { type: "string" },
        },
        required: ["symbol", "side", "usd"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_wallets",
      description: "Which Solana wallets can sign on this desk, and how a market differs from a resting limit.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "cash_out",
      description: "Tell the person how USDC becomes cash. Does not open MoneyGram and does not sign.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "short_book",
      description: "Whether a name has a real short market. A token sale is not a short.",
      parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] },
    },
  },
  {
    type: "function",
    function: {
      name: "make_subagent",
      description: "Make one sub-agent for a test or a job the user asked to split off. Call this when they ask for a sub-agent, or when a test needs its own agent. Do not call it for a normal question. It cannot sign.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          purpose: { type: "string" },
        },
        required: ["purpose"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "simulate_pullback",
      description: "Walk-forward the pullback on closed bars for one symbol they named. Use this when they ask to research, simulate, backtest, or build a strategy. It returns the trade count, win rate, and expectancy. It does not sign and it does not queue a trade. If the sample is thin or the expectancy is not positive, say it is not deployable.",
      parameters: {
        type: "object",
        properties: {
          symbol: { type: "string" },
          span: { type: "string", description: "15, 60, 240, or 1D. Omit it and their sentence decides." },
        },
        required: ["symbol"],
      },
    },
  },
];

function runTool(name: string, raw: string, book: Book[], cap: number, said: string, now: DeskNow = EMPTY_NOW): { content: string; trace: Trace; proposal: Proposal | null; act?: DeskAct | null } {
  let args: Record<string, unknown> = {};
  try {
    args = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    args = {};
  }
  if (name === "make_subagent") {
    const purpose = typeof args.purpose === "string" ? args.purpose.trim() : "";
    const called = typeof args.name === "string" ? args.name.trim() : "";
    if (!purpose) return { content: "No job. No sub-agent was made.", trace: { tool: "Sub-agent", detail: "Refused" }, proposal: null };
    const agentName = (called || purpose.split(/[.\n]/)[0] || "Agent").slice(0, 28);
    return {
      content: `Made ${agentName}. It is on Agents. It cannot sign.`,
      trace: { tool: "Sub-agent", detail: agentName },
      proposal: null,
      act: { do: "agent", name: agentName, purpose: purpose.slice(0, 2000) },
    };
  }
  if (name === "read_cap") {
    return { content: `Cap is $${cap}.`, trace: { tool: "Cap", detail: `$${cap}` }, proposal: null };
  }
  if (name === "list_jobs") {
    return { content: "This agent works inside Senda. It reads the book, quotes on the harness, and queues for the person to sign. It does not run a marketing desk or a travel desk.", trace: { tool: "Desk", detail: "In the app" }, proposal: null };
  }
  if (name === "read_book") {
    const symbol = typeof args.symbol === "string" ? args.symbol : "";
    const one = symbol ? findName(book, symbol) : undefined;
    if (one && !(one.last > 0)) {
      return { content: `${one.symbol} is on the tape. This snapshot has no last for it, so I will not state one.`, trace: { tool: "Book", detail: `${one.symbol} no last` }, proposal: null };
    }
    if (symbol && !one) {
      return { content: `${symbol} is not a listed name on this snapshot. I will not invent a price. A long or a short is a different book.`, trace: { tool: "Book", detail: `${symbol} missing` }, proposal: null };
    }
    if (one) {
      return {
        content: `${one.symbol} last ${money(one.last)}, ${prem(one.premium)}.`,
        trace: { tool: "Book", detail: `${one.symbol} ${money(one.last)}` },
        proposal: null,
      };
    }
    const off = book.filter((row) => row.premium != null && Math.abs(row.premium) >= 0.02).slice(0, 6);
    const line = off.length
      ? off.map((row) => `${row.symbol} ${money(row.last)} ${prem(row.premium)}`).join("; ")
      : "Nothing on this snapshot is 2% through its mark.";
    return { content: line, trace: { tool: "Book", detail: off.length ? `${off.length} off the mark` : "Nothing 2% off" }, proposal: null };
  }
  if (name === "draft_play") {
    const sentence = typeof args.sentence === "string" && args.sentence.trim() ? args.sentence : said;
    const play = parsePlay(sentence, book.map((row) => row.symbol));
    if ("error" in play) return { content: play.error, trace: { tool: "Play", detail: "Not a play" }, proposal: null };
    return {
      content: `${play.side} ${play.symbol} if the bar is ${play.direction} ${play.changePct}%. $${play.usd}. Not a fill.`,
      trace: { tool: "Play", detail: `${play.side} ${play.symbol}` },
      proposal: null,
    };
  }
  if (name === "list_wallets") {
    return {
      content: "Phantom, Solflare, Backpack, Nightly, and Coin98 sign if that extension is in the browser. A market or TWAP signs immediately. A buy limit, sell limit, buy stop, or sell stop rests on Jupiter at the typed price. The agent does not sign.",
      trace: { tool: "Wallets", detail: "Market signs, limit rests" },
      proposal: null,
    };
  }
  if (name === "cash_out") {
    return {
      content: "USDC to cash is MoneyGram, on Pay. Phantom, Solflare, or Backpack signs. An agent does not. A reference appears only after their status read says completed.",
      trace: { tool: "Cash", detail: "MoneyGram, person signs" },
      proposal: null,
    };
  }
  if (name === "short_book") {
    const symbol = typeof args.symbol === "string" ? args.symbol : "";
    const found = shortBook(symbol);
    if (!found) return { content: `${symbol || "That name"} has no short market. Selling the token is not a short.`, trace: { tool: "Short", detail: "None" }, proposal: null };
    return { content: `${symbol} can be shorted on ${found.label}. That still needs a signature.`, trace: { tool: "Short", detail: found.label }, proposal: null };
  }
  if (name === "propose_send") {
    const to = typeof args.to === "string" ? args.to : "";
    const symbol = typeof args.symbol === "string" && args.symbol.trim() ? args.symbol.trim() : "USDC";
    const amount = typeof args.amount === "number" ? args.amount : Number(args.usd);
    const pay = parsePay(`send ${amount} ${symbol} to ${to}`, {
      bag: book.map((row) => ({ symbol: row.symbol, mint: "", decimals: row.symbol === "SOL" ? 9 : 0, ui: null, last: row.last })),
      cap,
    });
    if (!pay || "error" in pay) return { content: pay && "error" in pay ? pay.error : "That send was not queued.", trace: { tool: "Send", detail: "Refused" }, proposal: null };
    return {
      content: `Queued ${pay.amount} ${pay.symbol} to ${pay.to}. Not sent.`,
      trace: { tool: "Send", detail: `${pay.amount} ${pay.symbol}` },
      proposal: { symbol: pay.symbol, side: "send", usd: pay.usd || pay.amount, to: pay.to, why: pay.why, kind: pay.kind, amount: pay.amount, mint: pay.mint, decimals: pay.decimals },
    };
  }
  if (name === "propose_trade") {
    const symbol = typeof args.symbol === "string" ? args.symbol : "";
    const side = args.side === "sell" ? "sell" : "buy";
    const asked = said.toLowerCase();
    const named = symbol && asked.includes(symbol.toLowerCase());
    const ordered = /\b(buy|sell|short|queue|send)\b/.test(asked);
    if (!named || !ordered) {
      return { content: "They asked. They did not name this and tell you to queue it. Answer. Do not queue.", trace: { tool: "Queue", detail: "Not ordered" }, proposal: null };
    }
    const usd = typeof args.usd === "number" ? args.usd : Number(args.usd);
    const row = findName(book, symbol);
    if (!row) return { content: `${symbol || "That name"} is not on the book. Nothing queued.`, trace: { tool: "Queue", detail: "Refused" }, proposal: null };
    const fit = fitSize(usd, cap, row.liquidity);
    if (!fit.ok) return { content: fit.line, trace: { tool: "Queue", detail: "Refused" }, proposal: null };
    const why = typeof args.why === "string" && args.why.trim() ? args.why.trim().slice(0, 160) : `${row.symbol} ${prem(row.premium)}.`;
    return {
      content: `Queued ${side} ${row.symbol} $${fit.usd}.${fit.note} Not signed.`,
      trace: { tool: "Queue", detail: `${side} ${row.symbol} $${fit.usd}` },
      proposal: { symbol: row.symbol, side, usd: fit.usd, why },
    };
  }
  if (name === "list_desks") {
    return { content: DESKS, trace: { tool: "Desks", detail: "Already built" }, proposal: null };
  }
  if (name === "read_account") {
    const pockets = now.pockets.length ? now.pockets.map((row) => `${row.name} ${row.balance} ${row.ccy}`).join(", ") : "none";
    const held = now.holdings.length ? now.holdings.slice(0, 8).map((row) => `${row.symbol} ${money(row.usd)}`).join(", ") : "no wallet snapshot on this turn";
    return { content: `Pockets: ${pockets}. Holdings: ${held}. Cap $${cap}.`, trace: { tool: "Account", detail: now.pockets.length ? `${now.pockets.length} pockets` : "No pockets" }, proposal: null };
  }
  if (name === "open_pocket") {
    const titled = pocketName(typeof args.name === "string" ? args.name : "");
    if (!titled.ok) return { content: titled.line, trace: { tool: "Pockets", detail: "No name" }, proposal: null };
    return { content: `Opened ${titled.name}. Cash on this phone. Chain USDC did not move.`, trace: { tool: "Pockets", detail: titled.name }, proposal: null, act: { do: "pocket", name: titled.name, ccy: "USD" } };
  }
  if (name === "set_cap") {
    const usd = typeof args.usd === "number" ? args.usd : Number(args.usd);
    const asked = /\b(set|raise|change|make|put|cap|limit)\b/i.test(said);
    if (!asked || !(usd >= CAP_SET_MIN) || usd > CAP_MAX) return { content: `They did not name a cap between $${CAP_SET_MIN} and $${CAP_MAX}. Nothing changed.`, trace: { tool: "Cap", detail: "Refused" }, proposal: null };
    return { content: `Send cap is $${usd}.`, trace: { tool: "Cap", detail: `$${usd}` }, proposal: null, act: { do: "cap", usd } };
  }
  return { content: "That tool is not on this desk.", trace: { tool: "Desk", detail: name || "unknown" }, proposal: null };
}

function mintOf(book: Book[], symbol: string): string {
  const row = findName(book, symbol);
  if (row?.mint && row.mint.length >= 32) return row.mint;
  const hit = UNIVERSE.find((item) => item.symbol.toLowerCase() === symbol.trim().toLowerCase());
  return hit?.mint && hit.mint.length >= 32 ? hit.mint : "";
}

async function runSim(raw: string, book: Book[], cap: number, said: string): Promise<{ content: string; trace: Trace; strategy: DeskStrategy | null }> {
  let args: Record<string, unknown> = {};
  try {
    args = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    args = {};
  }
  const symbol = typeof args.symbol === "string" ? args.symbol.trim() : "";
  if (!symbol) return { content: "No symbol. Nothing was simulated.", trace: { tool: "Sim", detail: "No symbol" }, strategy: null };
  const mint = mintOf(book, symbol);
  if (!mint) return { content: `${symbol} is not a chart this desk can load. Nothing was simulated.`, trace: { tool: "Sim", detail: "No mint" }, strategy: null };
  const span = barSpan(`${typeof args.span === "string" ? args.span : ""} ${said}`);
  const loaded = await loadBars(mint, span);
  const bars = loaded.bars.filter((bar) => bar.close > 0).map((bar) => ({ time: bar.time, high: bar.high, low: bar.low, close: bar.close }));
  const sim = pullback(bars);
  const row = findName(book, symbol);
  const last = row && row.last > 0 ? money(row.last) : "no last on this turn";
  const trades = sim.ok ? sim.trades : 0;
  const tradable = Boolean(sim.ok && sampleTradable(trades, sim.ok ? sim.expectancyR : 0));
  const strategy: DeskStrategy = {
    name: `${(row?.symbol || symbol).toUpperCase()} pullback`,
    symbol: (row?.symbol || symbol).toUpperCase(),
    side: sim.ok ? sim.side : "buy",
    usd: Math.min(25, cap),
    thesis: sim.line,
    rule: sim.ok ? sim.rule : sim.line,
    mint,
    sim: {
      trades,
      winRate: sim.ok ? sim.winRate : 0,
      expectancyR: sim.ok ? sim.expectancyR : 0,
      profitFactor: sim.ok ? sim.profitFactor : 0,
      maxDdR: sim.ok ? sim.maxDdR : 0,
      tradable,
      span,
    },
  };
  return {
    content: `${strategy.symbol} last ${last}. ${sim.line} ${tradable ? "They can sign a queue. Do not sign it yourself." : "Not deployable. Do not queue it."}`,
    trace: { tool: "Sim", detail: `${strategy.symbol} ${span} · ${trades}` },
    strategy,
  };
}

type ApiMessage = {
  role: string;
  content?: string | null;
  tool_calls?: { id: string; type: string; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

function chatUrl(base: string): string | null {
  try {
    const url = new URL(base.trim());
    if (url.protocol !== "https:") return null;
    const path = url.pathname.replace(/\/$/, "");
    if (path.endsWith("/chat/completions")) return url.origin + path;
    return `${url.origin}${path || "/v1"}/chat/completions`;
  } catch {
    return null;
  }
}

async function complete(endpoint: string, apiKey: string, model: string, messages: ApiMessage[]): Promise<ApiMessage> {
  const res = await fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(25_000),
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, temperature: 0.6, max_tokens: 900, messages, tools: TOOLS }),
  });
  const detail = res.ok ? "" : await res.text().catch(() => "");
  if (res.status === 401) throw new Error("key");
  if (/spending-limit|run out of credits/i.test(detail)) throw new Error("limit");
  if (res.status === 402) throw new Error("limit");
  if (!res.ok) throw new Error("down");
  const body = (await res.json()) as { choices?: Array<{ message?: ApiMessage }> };
  const message = body.choices?.[0]?.message;
  if (!message) throw new Error("empty");
  return message;
}

const HARNESS_METHODS = new Set(["desk", "list_names", "list_strategies", "list_missions", "quote", "queue_trade", "queue_batch", "check_coin", "discover", "screen", "short_book", "track", "list_trackers", "open_mission", "wire", "tape", "receipts", "inspect", "where", "link", "tray_cards", "pool_cards", "post_card", "star_card", "list_games", "post_game"]);

async function runHarness(token: string, raw: string): Promise<{ content: string; trace: Trace; credit: boolean }> {
  let args: Record<string, unknown> = {};
  try {
    args = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    args = {};
  }
  const method = typeof args.method === "string" ? args.method : "";
  if (!HARNESS_METHODS.has(method)) return { content: "That is not a harness method. Nothing was called.", trace: { tool: "Harness", detail: "Refused" }, credit: true };
  if (method !== "link" && !token) return { content: "No harness is open on this phone because no wallet is connected. Connect Phantom. Then this agent uses the same door an outside agent uses. Nothing was queued.", trace: { tool: "Harness", detail: "No wallet" }, credit: true };
  const params = { ...args };
  delete params.method;
  try {
    const { harnessCall } = await import("@/lib/agent-harness.server");
    const result = await harnessCall(method, token, params);
    return { content: JSON.stringify(result).slice(0, 3500), trace: { tool: "Harness", detail: method }, credit: !("credit" in result) || result.credit !== false };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The harness did not answer.";
    return { content: message, trace: { tool: "Harness", detail: method }, credit: true };
  }
}

type DeskOk = { ok: true; provider: "senda" | "own"; model: string; usd: number; text: string; trace: Trace[]; proposal: Proposal | null; act: DeskAct | null; strategy: DeskStrategy | null; harnessToken: string | null };
type DeskFail = { ok: false; error: string; harnessToken: string | null };

export const askDesk = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => Ask.parse(input))
  .handler(async ({ data, context }): Promise<DeskOk | DeskFail> => {
    const lane = data.lane ?? { provider: "senda" as const, model: "grok-4.5" };
    const own = lane.provider === "own";
    const model = own ? (lane.model || "").trim() : OFFERED.has(lane.model || "") ? (lane.model as string) : "grok-4.5";
    const endpoint = own ? chatUrl(lane.base || "") : "https://api.x.ai/v1/chat/completions";
    const apiKey = own ? (lane.key || "").trim() : process.env.XAI_API_KEY || "";
    if (own && !endpoint) return { ok: false, error: "Your model needs an https address.", harnessToken: null };
    if (own && !model) return { ok: false, error: "Name the model.", harnessToken: null };
    if (own) {
      try {
        const { readGrok } = await import("@/lib/grok-access.server");
        const held = await readGrok(context.userId);
        if (!(held.boughtCents > 0)) return { ok: false, error: "A key you bring is on a paid account. Brief still answers.", harnessToken: null };
      } catch {
        return { ok: false, error: "The account book did not answer. A key you bring stays off.", harnessToken: null };
      }
    }
    if (!apiKey) return { ok: false, error: "I didn't reach the model. Nothing was signed.", harnessToken: null };
    let harnessToken = (data.harness || "").trim().slice(0, 180);
    let freshToken: string | null = null;
    if (!harnessToken && (data.owner || "").length >= 32) {
      try {
        const { harnessCall } = await import("@/lib/agent-harness.server");
        const opened = await harnessCall("open_harness", "", { owner: data.owner });
        const next = typeof opened.token === "string" ? opened.token : "";
        if (next) {
          harnessToken = next;
          freshToken = next;
        }
      } catch {
        /* the book on this turn still stands */
      }
    }
    const now: DeskNow = { holdings: data.holdings ?? [], pockets: data.pockets ?? [] };
    const yours = data.agents.length ? data.agents.map((row) => `${row.name}: ${row.purpose}`).join("; ") : "none yet";
    const walletLine = (data.owner || "").length >= 32 ? "A wallet is connected. You do not hold its key." : "No wallet is connected. Do not invent a balance.";
    const doorLine = harnessToken ? "The harness on this phone is open. Use the harness tool. It is the same door an outside agent uses." : "No harness is open on this phone.";
    const bookLine = data.book.length ? data.book.slice(0, 12).map((row) => `${row.symbol} ${money(row.last)} (${prem(row.premium)})`).join(", ") : "empty";
    const pocketLine = now.pockets.length ? now.pockets.map((row) => `${row.name} ${row.balance} ${row.ccy}`).join(", ") : "none";
    const heldLine = now.holdings.length ? now.holdings.slice(0, 8).map((row) => `${row.symbol} ${money(row.usd)}`).join(", ") : "none on this turn";
    const seat = data.seat
      ? `You are ${data.seat.name}, working inside Senda as a ${data.seat.kind} agent. The job they gave you: ${data.seat.purpose}. Stay inside that job and inside this app.`
      : "You are Senda. You run this desk on their phone. You can make another agent when they ask. You look at the same screen they do. You do not sign.";
    const messages: ApiMessage[] = [
      {
        role: "system",
        content: `${seat} You work in this app. You are not a coach. You do not have a marketing desk, a travel desk, or a business department. ${walletLine} ${doorLine} Talk like a person who is looking at the app with them. A few sentences. No menus. If they ask what you can do, name only what this turn can actually do: read the book already on screen, check a coin, quote a size, queue a buy or a sell for them to sign, find a file, open a pocket, set the cap, simulate a pullback, or make a sub-agent. You do not sign. Never invent a price, a balance, a fill, an address, or a file path. A file is found with harness method link and a path or a token. That call is orb-links. Say the verdict it returns: FRESH, STALE, MISSING, or UNKNOWN. A number you say comes from the book on this turn or from a harness result you just got. Before a trade, call harness method quote. If it errors or says thin, say that and do not queue. propose_trade is the sign card in this chat, only after that quote, and only when they named the symbol and the size. harness queue_trade is the mission queue and needs an open mission id from list_missions. If there is no open mission, say so. Do not open a mission unless they named the bankroll and the daily aim. Do not call propose_trade and queue_trade for the same order. check_coin before you describe a mint you were not shown. If it says refused, stop. make_subagent only when they ask for a sub-agent. simulate_pullback only when they ask to simulate or backtest. A pocket or a cap changes only when they ask, and a cap needs the number they named. Book this turn: ${bookLine}. Pockets: ${pocketLine}. Holdings: ${heldLine}. Their agents: ${yours}. Cap is $${data.cap}.`,
      },
      ...data.history.map((row) => ({ role: row.role, content: row.text })),
      { role: "user", content: data.text },
    ];
    const trace: Trace[] = [];
    let proposal: Proposal | null = null;
    let act: DeskAct | null = null;
    let strategy: DeskStrategy | null = null;
    const list = own ? 0 : turnUsd(model);
    const cents = Math.round(list * 100);
    let usd = list;
    let charged = 0;
    const release = async () => {
      if (!charged) return;
      const back = charged;
      charged = 0;
      const { refundGrok } = await import("@/lib/grok-access.server");
      await refundGrok(context.userId, back);
    };
    if (cents > 0) {
      try {
        const { takeGrok } = await import("@/lib/grok-access.server");
        const took = await takeGrok(context.userId, cents);
        if (!took.ok) {
          const { takeFreeBrief } = await import("@/lib/agent-free");
          const free = await takeFreeBrief(context.userId, list).catch(() => false);
          if (!free) return { ok: false, error: `${took.why} This turn is $${list.toFixed(2)}. Ten Brief turns a day are free.`, harnessToken: null };
          usd = 0;
        } else charged = cents;
      } catch {
        const { takeFreeBrief } = await import("@/lib/agent-free");
        const free = list <= 0.01 && (await takeFreeBrief(context.userId, list).catch(() => false));
        if (!free) return { ok: false, error: "The account book did not answer. Nothing was charged.", harnessToken: null };
        usd = 0;
      }
    }
    let waive = false;
    const done = (text: string): DeskOk => ({ ok: true, provider: own ? "own" : "senda", model, usd: waive ? 0 : usd, text, trace, proposal, act, strategy, harnessToken: freshToken });
    try {
      for (let turn = 0; turn < 4; turn += 1) {
        const message = await complete(endpoint as string, apiKey, model, messages);
        const calls = message.tool_calls ?? [];
        if (!calls.length) {
          const text = (message.content || "").trim();
          if (!text) break;
          if (proposal && proposal.usd > 50) waive = true;
          if (waive) await release();
          return done(text);
        }
        messages.push(message);
        for (const call of calls) {
          const toolName = call.function?.name || "";
          if (toolName === "simulate_pullback") {
            const ran = await runSim(call.function?.arguments || "", data.book, data.cap, data.text);
            trace.push(ran.trace);
            if (ran.strategy) strategy = ran.strategy;
            messages.push({ role: "tool", tool_call_id: call.id, content: ran.content });
            continue;
          }
          if (toolName === "harness") {
            const ran = await runHarness(harnessToken, call.function?.arguments || "");
            if (!ran.credit) waive = true;
            trace.push(ran.trace);
            messages.push({ role: "tool", tool_call_id: call.id, content: ran.content });
            continue;
          }
          const ran = runTool(toolName, call.function?.arguments || "", data.book, data.cap, data.text, now);
          trace.push(ran.trace);
          if (ran.proposal) proposal = ran.proposal;
          if (ran.act) act = ran.act;
          messages.push({ role: "tool", tool_call_id: call.id, content: ran.content });
        }
      }
      if (proposal && proposal.usd > 50) waive = true;
      if (proposal || strategy) {
        if (waive) await release();
        return done(proposal ? "Queued in this chat. You still sign. This is not a fill." : strategy?.thesis || "Simulated. You still sign.");
      }
      await release();
      return { ok: false, error: "I didn't get an answer. Nothing was signed. The turn was put back.", harnessToken: freshToken };
    } catch (error) {
      await release();
      const code = error instanceof Error ? error.message : "";
      if (code === "key" || code === "limit") return { ok: false, error: "The desk model is out of credit on this account. Connect your own model. Nothing was signed.", harnessToken: freshToken };
      return { ok: false, error: "I didn't get an answer. Nothing was signed. The turn was put back.", harnessToken: freshToken };
    }
  });
