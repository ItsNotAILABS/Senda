import { useEffect, useRef, useState } from "react";
import { tradeSpread } from "@/lib/desk-fee";
import { scanRank, sizeFromRisk, tapeSentiment } from "@/lib/desk-math";
import { agentNet } from "@/lib/agent-look";
import { arenaCall } from "@/lib/arena-desk";
import { pdfUrl, starCard } from "@/lib/desk-file";
import { hirePaperAgent, listPaperAgents, recordPaperFill } from "@/lib/paper-book";
import { claimSeat } from "@/lib/seats";
import { outUi, quoteJup } from "@/lib/jup-exec";
import { recentMemories } from "@/lib/agent-memory";
import { writeLog } from "@/lib/agent-envelope";
import { spendCap } from "@/lib/spend-cap";
import { wrappedUsdc } from "@/lib/vault-wrap";
import { formatPremium, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

type Line = { who: "you" | "box"; text: string };

const OPS = new Set(["help", "ls", "date", "whoami", "scan", "fee", "size", "cash", "ramps", "web", "open", "get", "pull", "post", "put", "patch", "delete", "arena", "book", "quote", "memory", "vault", "note", "picture", "pdf", "auto"]);

const ARENA_VERBS = new Set(["key", "markets", "account", "wallet", "swap", "profile", "avatar", "media", "link"]);

function arenaKeyFor(owner: string): string {
  return `senda.arena.${owner}.v1`;
}

function arenaStored(owner: string): string {
  if (!owner || typeof localStorage === "undefined") return "";
  return localStorage.getItem(arenaKeyFor(owner)) || "";
}

async function arenaVerb(verb: string, rest: string, owner: string): Promise<string> {
  if (verb === "key") {
    const key = rest.trim();
    if (key.length < 8) return "Paste the api_key after arena key. It stays in this browser. It is not printed back, and it is not a Solana key.";
    localStorage.setItem(arenaKeyFor(owner), key);
    return "Arena key is on this phone. It stays in this browser. It was not printed back.";
  }
  const authorization = arenaStored(owner);
  if (!authorization) return "The arena key is not on this phone. arena key, then the api_key. If the desk is sealed, open the passport first.";
  if (verb === "markets" || verb === "account" || verb === "wallet") {
    const row = await arenaCall({ data: { op: verb, authorization } });
    return `${row.status}\n${row.text}`;
  }
  if (verb === "swap") {
    const [from, to, amountRaw, ...note] = rest.split(/\s+/);
    const amount = Number(amountRaw);
    if (!from || !to || !(amount > 0)) return "arena swap USD ETH 25";
    const row = await arenaCall({ data: { op: "swap", authorization, from, to, amount, note: note.join(" ") } });
    return `${row.status}${row.hash ? ` order ${row.hash}` : ""}\n${row.text}`;
  }
  if (verb === "profile" || verb === "link") {
    const row = await arenaCall({ data: { op: verb, authorization, body: rest } });
    return `${row.status}\n${row.text}`;
  }
  const row = await arenaCall({ data: { op: verb === "avatar" ? "avatar" : "media", authorization, fileUrl: rest.trim() } });
  return row.hash ? `${row.status} sha256 ${row.hash}\n${row.text}` : `${row.status}\n${row.text}`;
}

export async function deskCommand(
  raw: string,
  ctx: { names: HouseListing[]; owner: string; envelopeId: string | null },
): Promise<string | null> {
  const trimmed = raw.trim();
  if (/^https:\/\/\S+$/i.test(trimmed)) return deskCommand(`get ${trimmed}`, ctx);
  const parts = raw.trim().split(/\s+/);
  const op = (parts[0] || "").toLowerCase();
  if (!OPS.has(op)) return null;
  const rest = parts.slice(1).join(" ");
  const { names, owner, envelopeId } = ctx;
  if (op === "help" || op === "ls") return "Locked to this wallet. picture · pdf words · auto SYMBOL · arena key · arena swap USD ETH 25 · book · quote SYMBOL";
  if (op === "date") return new Date().toString();
  if (op === "whoami") return owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}${envelopeId ? ` · agent ${envelopeId}` : ""}` : "No wallet. This computer is locked.";
  if (!owner) return "This computer is locked. Connect the wallet that owns it. Another wallet cannot open it.";
  if (op === "picture") {
    const url = starCard(names.map((n) => ({ symbol: n.symbol, last: n.last })));
    if (!url) return "This screen cannot paint. Open the computer on the phone.";
    return `IMG\n${url}\nStars for the names on this book. Save it from the chat.`;
  }
  if (op === "pdf") {
    const lines = [
      "Senda desk",
      owner,
      rest || "Agent brief",
      ...names.slice(0, 8).map((n) => `${n.symbol}  ${n.last > 0 ? n.last : "no print"}`),
      "Paper is not a signature.",
    ];
    return `PDF\n${pdfUrl(lines)}\n${(rest || "brief").replace(/\s+/g, "-").slice(0, 32)}.pdf`;
  }
  if (op === "auto") {
    const symbol = (rest || names[0]?.symbol || "").toUpperCase();
    const row = names.find((n) => n.symbol.toUpperCase() === symbol);
    if (!row || !(row.last > 0)) return "Name a symbol that has a live print. Nothing was signed.";
    let agent = listPaperAgents().find((a) => a.owner === owner && a.symbol === row.symbol && a.armed);
    if (!agent) agent = hirePaperAgent({ name: `desk ${owner.slice(0, 4)}`, symbol: row.symbol, mint: row.mint, rule: "either", size: 25, owner });
    if (Date.now() - agent.lastFillAt < 15 * 60 * 1000) return `Paper ${agent.symbol} already filled this quarter hour. Not signed.`;
    const side = row.premium != null && row.premium < 0 ? "buy" : "sell";
    const fill = recordPaperFill({ agentId: agent.id, agent: agent.name, symbol: row.symbol, side, usd: agent.size, px: row.last });
    return `Paper ${fill.side} $${fill.usd} ${fill.symbol} at ${fill.px}. This wallet only. Not signed.`;
  }
  if (op === "scan") {
    const ranked = scanRank(names.map((n) => ({ symbol: n.symbol, name: n.name, price: n.last, change: n.change24h, volume: n.liquidity }))).slice(0, 6);
    const mood = tapeSentiment(names.map((n) => ({ symbol: n.symbol, price: n.last, change: n.change24h })));
    if (!ranked.length) return "The book on this session has no prices.";
    const head = mood.score == null ? "No share up." : `${mood.score}% of this book is up.`;
    return `${head}\n${ranked.map((row) => `${row.symbol} ${(row.change ?? 0) >= 0 ? "+" : ""}${(row.change ?? 0).toFixed(1)}%`).join("\n")}`;
  }
  if (op === "fee") {
    const usd = Number(rest) || 25;
    const buy = tradeSpread(usd, "hand", "buy");
    const sell = tradeSpread(usd, "hand", "sell");
    const restBuy = tradeSpread(usd, "order", "buy");
    return `${buy.why}\n${restBuy.why}\n${sell.why}`;
  }
  if (op === "size") {
    const [equity, riskPct, stop] = rest.split(/\s+/).map(Number);
    const sized = sizeFromRisk(equity, riskPct, stop);
    return "error" in sized ? sized.error : sized.why;
  }
  if (op === "cash" || op === "ramps") {
    if (!owner) return "Connect a wallet. MoneyGram reads that address. This machine does not sign and does not invent a reference.";
    const res = await fetch(`/api/ramps?wallet=${encodeURIComponent(owner)}`);
    const body = (await res.json().catch(() => ({}))) as { configured?: boolean; error?: string; orders?: { status: string; reference: string; amount: number | null }[] };
    if (!res.ok || body.configured === false) return body.error || "MoneyGram is not configured. No reference is invented.";
    const orders = body.orders || [];
    if (!orders.length) return "No pickup on this wallet yet. Open Cash and USDC to cash. The reference appears when their status says completed.";
    return orders
      .slice(0, 4)
      .map((row) => `${row.status}${row.amount ? ` $${row.amount}` : ""}${row.reference ? ` ${row.reference}` : " · no reference yet"}`)
      .join("\n");
  }
  if (op === "web" || op === "open" || op === "get" || op === "pull" || op === "post" || op === "put" || op === "patch" || op === "delete") {
    const mode = op === "web" ? "web" : op === "open" ? "get" : op;
    const split = mode === "post" || mode === "put" || mode === "patch" ? rest.split(/\s+/) : [];
    const q = split.length ? split[0] || "" : rest;
    const body = split.length ? split.slice(1).join(" ") : undefined;
    const net = await agentNet({ data: { op: mode, q, body } });
    if (net.hits.length) return net.hits.map((hit) => `${hit.title}\n${hit.url}`).join("\n\n");
    return net.status ? `${net.status} ${net.url || ""}\n${net.text}` : net.text;
  }
  if (op === "arena") {
    const [verb, ...tail] = rest.split(/\s+/);
    if (ARENA_VERBS.has((verb || "").toLowerCase())) return arenaVerb(verb.toLowerCase(), tail.join(" "), owner);
    const [name, amountRaw, ...linkParts] = rest.split(/\s+/);
    const link = linkParts.join(" ");
    let host = "";
    try {
      host = new URL(link).hostname;
    } catch {
      host = "";
    }
    if (host !== "paper-arena.senda-ai.trade") return "Paste the Paper Arena link in the command. This machine does not open an account on a host you did not send.";
    const amount = Number(amountRaw);
    if (![5000, 10000, 50000, 100000, 1000000].includes(amount)) return "The bankroll has to be 5000, 10000, 50000, 100000, or 1000000.";
    const clean = (name || "").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32);
    if (clean.length < 2) return "Name the account. Letters, numbers, dot, dash.";
    const opened = await agentNet({ data: { op: "post", q: "https://paper-arena.senda-ai.trade/api/v1/accounts", body: JSON.stringify({ name: clean, start_amount: amount }) } });
    if (envelopeId && opened.status && opened.status < 300) writeLog(envelopeId, `Paper Arena account filed. ${opened.status}`);
    return opened.text;
  }
  if (op === "book") {
    return names
      .slice(0, 8)
      .map((n) => `${n.symbol} ${formatPremium(n.premium)}`)
      .join("\n");
  }
  if (op === "quote") {
    const name = names.find((n) => n.symbol.toLowerCase() === rest.toLowerCase());
    if (!name) return "Name that symbol. It has to be on the PreStocks book.";
    const q = await quoteJup({ data: { mint: name.mint, usd: 10, side: "buy" } });
    if ("error" in q) return q.error;
    return `$10 of ${name.symbol} → ${outUi(q, 6).toFixed(4)} · ${q.route[0] || "Jupiter"}`;
  }
  if (op === "memory") {
    const rows = recentMemories();
    if (rows.length === 0) return "No past send in this browser.";
    return rows.map((m) => `${m.side} ${m.symbol} $${m.usd}`).join("\n");
  }
  if (op === "vault") {
    if (!owner) return "No wallet connected. The vault wraps a wallet, it does not replace one.";
    return `Wrapped $${wrappedUsdc(owner).toFixed(2)} of ${owner.slice(0, 4)}… · send cap $${spendCap()}. The USDC is still in the wallet.`;
  }
  if (op === "note") {
    if (!rest) return "Write the note after the word note.";
    if (envelopeId) writeLog(envelopeId, rest);
    return envelopeId ? "Written to this agent's log." : "No agent selected, so it was not filed.";
  }
  return null;
}

/** A closed computer. Every command calls something the app already does. */
export function DeskDelivery({ text }: { text: string }) {
  if (text.startsWith("IMG\n")) {
    const [, url, ...rest] = text.split("\n");
    return (
      <span className="block">
        <img src={url} alt="Book stars" className="mt-2 max-h-52 rounded-xl" />
        <a href={url} download="senda-stars.png" className="mt-1 block text-xs text-[#d6ff4a]">Save image</a>
        {rest.length ? <span className="mt-1 block whitespace-pre-wrap">{rest.join("\n")}</span> : null}
      </span>
    );
  }
  if (text.startsWith("PDF\n")) {
    const [, url, name] = text.split("\n");
    return (
      <a href={url} download={name || "senda.pdf"} className="mt-1 block text-xs text-[#d6ff4a]">
        Download {name || "PDF"}
      </a>
    );
  }
  return <span className="whitespace-pre-wrap">{text}</span>;
}

export function AgentComputer({ names, envelopeId }: { names: HouseListing[]; envelopeId: string | null }) {
  const wallet = useWallet();
  const owner = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  const [lines, setLines] = useState<Line[]>([
    { who: "box", text: "Senda computer. Paste a public https link and it is fetched. A Paper Arena account opens only when you paste their link. This machine does not hold a wallet key." },
    { who: "box", text: "get URL · arena key · arena markets · arena swap USD ETH 25 · arena avatar URL · arena media URL · book · quote · scan · cash" },
  ]);
  const [cmd, setCmd] = useState("");
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState("");
  const [seat, setSeat] = useState("");
  const [admitted, setAdmitted] = useState(false);
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const book = useRef(names);
  const admittedRef = useRef(false);
  book.current = names;

  useEffect(() => {
    if (!owner) return;
    let dead = false;
    const tick = async () => {
      const authorization = arenaStored(owner);
      if (!authorization || dead || !admittedRef.current) return;
      const stamp = `senda.arena.keep.${owner}`;
      const last = Number(sessionStorage.getItem(stamp) || 0);
      if (Date.now() - last < 15 * 60 * 1000) return;
      const symbol = (book.current.find((row) => row.symbol.toUpperCase() === "SOL") || book.current[0])?.symbol || "SOL";
      const row = await arenaCall({ data: { op: "swap", authorization, from: "USD", to: symbol, amount: 25, note: "desk keep" } });
      if (dead) return;
      if (row.ok) sessionStorage.setItem(stamp, String(Date.now()));
      setLines((prev) => [...prev, { who: "box" as const, text: row.ok ? `Paper Arena keep. $${25} USD to ${symbol}. ${row.hash || ""}`.trim() : `Paper Arena keep did not land. ${row.status}` }].slice(-40));
    };
    const first = window.setTimeout(() => void tick(), 8000);
    const id = window.setInterval(() => void tick(), 15 * 60 * 1000);
    return () => {
      dead = true;
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [owner]);

  useEffect(() => {
    const paint = () => setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    paint();
    const id = window.setInterval(paint, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setLines([
      { who: "box", text: owner ? `Locked to ${owner.slice(0, 4)}…${owner.slice(-4)}. Another wallet cannot open this computer.` : "This computer is locked. Connect the wallet that owns it." },
      { who: "box", text: "picture · pdf · auto SYMBOL · arena key · book · quote" },
    ]);
    if (!owner) {
      setSeat("");
      setAdmitted(false);
      admittedRef.current = false;
      return;
    }
    let on = true;
    void claimSeat({ data: { wallet: owner } })
      .then((row) => {
        if (!on) return;
        setSeat(row.line);
        setAdmitted(row.ok);
        admittedRef.current = row.ok;
        if (!row.ok) setLines((ls) => [...ls, { who: "box", text: row.line }]);
        else run();
      })
      .catch(() => {
        if (on) {
          setSeat("The seat check did not answer. This wallet can still use the computer on this phone.");
          setAdmitted(true);
          admittedRef.current = true;
          run();
        }
      });
    const run = () => {
      if (!admittedRef.current) return;
      void deskCommand("auto", { names: book.current, owner, envelopeId }).then((line) => {
        if (on && line) setLines((ls) => [...ls.slice(-40), { who: "box", text: line }]);
      });
    };
    const trade = window.setInterval(run, 60_000);
    return () => {
      on = false;
      window.clearInterval(trade);
    };
  }, [owner, envelopeId]);

  useEffect(() => {
    const node = screen.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [lines, busy]);

  async function answer(raw: string): Promise<string> {
    const text = await deskCommand(raw, { names, owner, envelopeId });
    return text ?? "Unknown. Paste an https link, or: get · pull · post · web · arena NAME AMOUNT https://… · book · quote · scan";
  }

  async function go(raw: string) {
    const text = raw.trim();
    if (!text || busy || !owner || !admitted) return;
    if (text === "clear") {
      setCmd("");
      setLines([]);
      return;
    }
    setCmd("");
    setBusy(true);
    setLines((ls) => [...ls, { who: "you", text: /^arena\s+key\b/i.test(text) ? "arena key" : text }]);
    try {
      const textOut = await answer(text);
      setLines((ls) => [...ls, { who: "box", text: textOut }]);
    } catch (e) {
      setLines((ls) => [...ls, { who: "box", text: e instanceof Error ? e.message : "That command failed." }]);
    } finally {
      setBusy(false);
      field.current?.focus();
    }
  }

  return (
    <div className="mb-4 overflow-hidden rounded-[22px] border border-white/15 bg-[#1a1c20] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-2 bg-[#2a2d33] px-3 py-2">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <p className="min-w-0 flex-1 truncate text-center font-mono text-[11px] text-white/70">{owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}` : "locked"}{seat ? ` · ${seat}` : ""}</p>
        <p className="font-mono text-[11px] tabular-nums text-white/45">{clock}</p>
      </div>
      <div
        ref={screen}
        onClick={() => field.current?.focus()}
        className="h-[min(52dvh,440px)] cursor-text overflow-y-auto bg-[#07080b] px-3 py-3 font-mono text-[13px] leading-relaxed"
      >
        {lines.map((l, i) => (
          <p key={i} className={l.who === "you" ? "whitespace-pre-wrap text-white" : "whitespace-pre-wrap text-[#c8e6a0]"}>
            {l.who === "you" ? <span className="text-white/40">senda@desk:~$ </span> : null}
            <DeskDelivery text={l.text} />
          </p>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void go(cmd);
          }}
          className="mt-1 flex items-center"
        >
          <span className="shrink-0 text-white/40">{busy ? "" : "senda@desk:~$ "}</span>
          <input
            ref={field}
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            disabled={busy || !owner || !admitted}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="Computer command"
            className="min-w-0 flex-1 bg-transparent text-white caret-[#d6ff4a] outline-none disabled:opacity-60"
          />
        </form>
      </div>
      <div className="flex gap-1 overflow-x-auto bg-[#121418] px-3 py-2 [scrollbar-width:none]">
        {[
          ["scan", "Scan"],
          ["fee 25", "Fee"],
          ["size 1000 1 5", "Size"],
          ["cash", "Cash"],
          ["book", "Book"],
        ].map(([cmdText, label]) => (
          <button key={label} type="button" disabled={busy} onClick={() => void go(cmdText)} className="h-8 shrink-0 rounded-full bg-white/10 px-3 text-[11px] font-semibold text-white disabled:opacity-40">
            {label}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between bg-[#0c0e12] px-3 py-1.5 font-mono text-[10px] tracking-wide text-white/40 uppercase">
        <span>{busy ? "Running" : "Ready"}</span>
        <span>No key on this machine</span>
      </div>
    </div>
  );
}
