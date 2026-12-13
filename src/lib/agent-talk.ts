/** One desk, one conversation. Tools read and queue. Nothing here signs. */

import { createServerFn } from "@tanstack/react-start";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { parsePlay } from "@/lib/playbook";
import { shortBook } from "@/lib/short-market";

const BookRow = z.object({
  symbol: z.string().min(1).max(16),
  last: z.number(),
  premium: z.number().nullable(),
  change24h: z.number().nullable(),
  liquidity: z.number().optional(),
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
});

type Book = z.infer<typeof BookRow>;
type Proposal = { symbol: string; side: "buy" | "sell" | "send"; usd: number; why: string; to?: string };
type Trace = { tool: string; detail: string };

const JOBS = [
  "Financial analysis. Read who is cheap, who is rich, and which pool is thin.",
  "Marketing. Turn what they sell into an audience, an offer, and one post.",
  "Business. Name the unit, the constraint, and the decision in front of them.",
  "Decision. Lay out the options they named. Do not pick.",
  "Portfolio. Read the names they care about against the book. Do not sign.",
  "Travel. Build the trip from the cities, dates, and budget they wrote.",
  "Economics. Frame the question, then check any name against the print.",
  "Trading desk. Queue one buy or sell under the cap. They still sign.",
  "Research. Keep a question, a finding, and what to read next.",
  "Tools on the desk: read the book, remember a look, write a brief, queue a trade, draft a play from one sentence, open a Coffer wallet for an agent. Grants and the meter are desks. None of them get a key.",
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

export function deskRead(text: string, book: Book[], cap: number, agents: { name: string; purpose: string }[]) {
  return localTalk(text, book, cap, agents);
}

function localTalk(text: string, book: Book[], cap: number, agents: { name: string; purpose: string }[]): { text: string; trace: Trace[]; proposal: Proposal | null } {
  const trace: Trace[] = [];
  const name = mentioned(text, book);
  const size = dollarsOf(text);
  const sell = /\b(sell|short)\b/i.test(text);
  const buy = /\b(buy|long)\b/i.test(text);
  if (/\b(send|pay|transfer)\b/i.test(text)) {
    const usd = size;
    const to = readAddress(text);
    trace.push({ tool: "Send", detail: to ? `${to.slice(0, 4)}…${to.slice(-4)}` : "No address" });
    if (!usd) return { text: `Say the dollars, like send $5 to a Solana address. The cap is $${cap}.`, trace, proposal: null };
    if (!to) return { text: "That is not a Solana address. Nothing was queued.", trace, proposal: null };
    const fit = fitSize(usd, cap);
    if (!fit.ok) return { text: fit.line, trace, proposal: null };
    return {
      text: `Queued $${fit.usd} USDC to ${to.slice(0, 4)}…${to.slice(-4)}. I did not send it.`,
      trace,
      proposal: { symbol: "USDC", side: "send", usd: fit.usd, to, why: `USDC to ${to}` },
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
  if (/\balert\b/i.test(text)) {
    trace.push({ tool: "Alerts", detail: "Price, percent, or quantity" });
    return { text: "Alerts sit on the ticket. A price, a percent, or a quantity. They fire while that tab is open. I can't arm one from this chat.", trace, proposal: null };
  }
  if (/\bpeso\b|\bmexico\b|\bbitso\b|\bspei\b|\bbrazil\b|\bpix\b/i.test(text)) {
    trace.push({ tool: "International", detail: "USDC signed here. The bank stays there." });
    return { text: "Mexico is a USDC send to the Solana address Bitso shows, quoted in pesos. SPEI stays in Bitso. Brazil, Guatemala, El Salvador, Colombia, Argentina, and Peru are on the house corridors. You still sign USDC.", trace, proposal: null };
  }
  if (/\bnigeria\b|\bnaira\b/i.test(text)) {
    trace.push({ tool: "International", detail: "No naira payout" });
    return { text: "Open World. USDC to a Solana address works now. cNGN is a swap on Solana. A naira payout into OPay, PalmPay, Kuda, or Moniepoint is not connected.", trace, proposal: null };
  }
  if (/\brent\b|empty account/i.test(text)) {
    trace.push({ tool: "Rent", detail: "Empty accounts only" });
    return { text: "Empty token accounts are on the wallet card. Close empty returns that SOL. You sign. An account that still holds tokens stays.", trace, proposal: null };
  }
  if (/\b(what can you|what do you do|your jobs|help me)\b/i.test(text)) {
    trace.push({ tool: "Jobs", detail: "The nine jobs on this desk" });
    const yours = agents.length ? ` You already have ${agents.map((row) => row.name).join(", ")}.` : "";
    return {
      text: `I can read the book, write the cheap and the rich, draft a post or a decision, plan a trip from what you actually wrote, or queue one trade under your $${cap} cap. I don't sign, and I don't get a key.${yours} Name a market or tell me which job.`,
      trace,
      proposal: null,
    };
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
      name: "list_jobs",
      description: "List what this desk can do. Analysis, marketing, business, decision, portfolio, travel, economics, trading, research.",
      parameters: { type: "object", properties: {} },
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
      name: "propose_send",
      description: "Queue a USDC send to a Solana address under the cap. Does not send.",
      parameters: {
        type: "object",
        properties: {
          usd: { type: "number" },
          to: { type: "string" },
        },
        required: ["usd", "to"],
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
];

function runTool(name: string, raw: string, book: Book[], cap: number, said: string): { content: string; trace: Trace; proposal: Proposal | null } {
  let args: Record<string, unknown> = {};
  try {
    args = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  } catch {
    args = {};
  }
  if (name === "read_cap") {
    return { content: `Cap is $${cap}.`, trace: { tool: "Cap", detail: `$${cap}` }, proposal: null };
  }
  if (name === "list_jobs") {
    return { content: JOBS, trace: { tool: "Jobs", detail: "Nine jobs, no key" }, proposal: null };
  }
  if (name === "read_book") {
    const symbol = typeof args.symbol === "string" ? args.symbol : "";
    const one = symbol ? findName(book, symbol) : undefined;
    if (symbol && !one) {
      return { content: `${symbol} is not on the book snapshot.`, trace: { tool: "Book", detail: `${symbol} missing` }, proposal: null };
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
    const usd = typeof args.usd === "number" ? args.usd : Number(args.usd);
    const to = readAddress(typeof args.to === "string" ? args.to : "");
    if (!to) return { content: "Not a Solana address. Nothing queued.", trace: { tool: "Send", detail: "Refused" }, proposal: null };
    const fit = fitSize(usd, cap);
    if (!fit.ok) return { content: fit.line, trace: { tool: "Send", detail: "Refused" }, proposal: null };
    return {
      content: `Queued $${fit.usd} USDC to ${to}. Not sent.`,
      trace: { tool: "Send", detail: `$${fit.usd} to ${to.slice(0, 4)}…${to.slice(-4)}` },
      proposal: { symbol: "USDC", side: "send", usd: fit.usd, to, why: `USDC to ${to}` },
    };
  }
  if (name === "propose_trade") {
    const symbol = typeof args.symbol === "string" ? args.symbol : "";
    const side = args.side === "sell" ? "sell" : "buy";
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
  return { content: "That tool is not on this desk.", trace: { tool: "Desk", detail: name || "unknown" }, proposal: null };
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

function sendaUsd(model: string): number {
  if (model === "grok-4.7") return 0.08;
  if (model === "grok-4.6") return 0.05;
  if (model === "grok-4.20-0309-reasoning") return 0.04;
  if (model === "grok-4.3" || model === "grok-4.20-0309-non-reasoning") return 0.01;
  return 0.02;
}

async function complete(endpoint: string, apiKey: string, model: string, messages: ApiMessage[]): Promise<ApiMessage> {
  const res = await fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(25_000),
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model, temperature: 0.4, max_tokens: 360, messages, tools: TOOLS }),
  });
  if (res.status === 401 || res.status === 403) throw new Error(res.status === 401 ? "key" : "credits");
  if (!res.ok) throw new Error("down");
  const body = (await res.json()) as { choices?: Array<{ message?: ApiMessage }> };
  const message = body.choices?.[0]?.message;
  if (!message) throw new Error("empty");
  return message;
}

type DeskOk = { ok: true; provider: "senda" | "own"; model: string; usd: number; text: string; trace: Trace[]; proposal: Proposal | null };

export const askDesk = createServerFn({ method: "POST" })
  .validator((input: unknown) => Ask.parse(input))
  .handler(async ({ data }): Promise<DeskOk | { ok: false; error: string }> => {
    const lane = data.lane ?? { provider: "senda" as const, model: "grok-4.5" };
    const own = lane.provider === "own";
    const model = own ? (lane.model || "").trim() : OFFERED.has(lane.model || "") ? (lane.model as string) : "grok-4.5";
    const endpoint = own ? chatUrl(lane.base || "") : "https://api.x.ai/v1/chat/completions";
    const apiKey = own ? (lane.key || "").trim() : process.env.XAI_API_KEY || "";
    if (own && !endpoint) return { ok: false, error: "Your model needs an https address, like https://api.openai.com/v1." };
    if (own && !model) return { ok: false, error: "Name the model. Senda does not guess it." };
    if (!apiKey) {
      return { ok: false, error: own ? "Paste the key for your model. It is sent with this message and not saved on the server." : "Senda's Grok is not on this server. Open Models and connect yours." };
    }
    const yours = data.agents.length ? data.agents.map((row) => `${row.name}: ${row.purpose}`).join("; ") : "none yet";
    const seat = data.seat
      ? `You are ${data.seat.name}, a ${data.seat.kind} agent on Senda. The job they gave you: ${data.seat.purpose}. Stay inside that job.`
      : "You are Senda, on one person's money desk.";
    const messages: ApiMessage[] = [
      {
        role: "system",
        content: `${seat} Short sentences. No headers. You do not sign and you do not hold a key. Where to send them: this chat talks. Forge writes a skill. Harness is the token an outside agent uses. Kit is the brief for Claude or Grok. Work is the paid board. Verify grades a live check, and CLEARS is not a fill. Call a tool for a price, the cap, a send, or a queue. A send is propose_send with dollars and a Solana address, and only if the dollars are inside the cap. A trade is propose_trade, and the size must stay inside two percent of that pool when liquidity is known. Never invent a price or an address. After a tool, say the result in one sentence. Jobs: ${JOBS} Their agents: ${yours}. Cap is $${data.cap}.`,
      },
      ...data.history.map((row) => ({ role: row.role, content: row.text })),
      { role: "user", content: data.text },
    ];
    const trace: Trace[] = [];
    let proposal: Proposal | null = null;
    const usd = own ? 0 : sendaUsd(model);
    try {
      for (let turn = 0; turn < 3; turn += 1) {
        const message = await complete(endpoint as string, apiKey, model, messages);
        const calls = message.tool_calls ?? [];
        if (!calls.length) {
          const text = (message.content || "").trim();
          if (!text) break;
          return { ok: true, provider: own ? "own" : "senda", model, usd, text, trace, proposal };
        }
        messages.push(message);
        for (const call of calls) {
          const ran = runTool(call.function?.name || "", call.function?.arguments || "", data.book, data.cap, data.text);
          trace.push(ran.trace);
          if (ran.proposal) proposal = ran.proposal;
          messages.push({ role: "tool", tool_call_id: call.id, content: ran.content });
        }
      }
      if (proposal) {
        return { ok: true, provider: own ? "own" : "senda", model, usd, text: "Queued. You still sign.", trace, proposal };
      }
      return { ok: false, error: "The model returned nothing. Nothing was queued." };
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "key") return { ok: false, error: own ? "That key was refused. Check it, or switch back to Senda's Grok." : "Senda's Grok refused the key on this server." };
      if (code === "credits") return { ok: false, error: own ? "That account is out of credit." : "Senda's Grok is out of credit on this server. Connect your own model and the turn is yours to pay." };
      return { ok: false, error: own ? "Your model did not answer. The address, the name, or the key is wrong." : "Grok did not answer. Try once more, or connect your own model." };
    }
  });
