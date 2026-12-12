import { useEffect, useRef, useState } from "react";
import { AgentSolo } from "@/components/agent-solo";
import { askDesk } from "@/lib/agent-talk";
import { spendCap } from "@/lib/spend-cap";
import type { HouseListing } from "@/lib/sol-house";
import type { Worker } from "@/lib/agent-workspace";
import type { StudioDesk } from "@/components/agent-studio";
import { cn } from "@/lib/utils";

type Proposal = { symbol: string; side: "buy" | "sell" | "send"; usd: number; why: string; to?: string; memo?: string };
type Trace = { tool: string; detail: string };
type Msg = {
  id: string;
  role: "you" | "agent";
  text: string;
  at: number;
  model?: string;
  trace?: Trace[];
  proposal?: Proposal | null;
};

const KEY = "senda.agent.chat.v1";

function load(): Msg[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY) || "[]") as Msg[];
    return Array.isArray(rows) ? rows.slice(-40) : [];
  } catch {
    return [];
  }
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function AgentChat({
  names,
  workers,
  busy,
  owner,
  onOpenDesk,
  onOpenAgent,
  onSign,
}: {
  names: HouseListing[];
  workers: Worker[];
  busy: boolean;
  owner: string;
  onOpenDesk: (desk: StudioDesk) => void;
  onOpenAgent: (id: string) => void;
  onSign: (row: Proposal) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [openTrace, setOpenTrace] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setMsgs(load());
  }, []);

  useEffect(() => {
    if (msgs.length) window.localStorage.setItem(KEY, JSON.stringify(msgs.slice(-40)));
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, asking]);

  async function send(textIn?: string) {
    const text = (textIn ?? draft).trim();
    if (!text || asking) return;
    const now = Date.now();
    const mine: Msg = { id: `${now}-you`, role: "you", text, at: now };
    const prior = [...msgs, mine];
    setMsgs(prior);
    setDraft("");
    setAsking(true);
    try {
      const answer = await askDesk({
        data: {
          text,
          cap: spendCap(),
          book: names.filter((row) => row.symbol && row.last > 0).slice(0, 24).map((row) => ({
            symbol: row.symbol,
            last: row.last,
            premium: row.premium ?? null,
            change24h: row.change24h ?? null,
            liquidity: row.liquidity > 0 ? row.liquidity : undefined,
          })),
          agents: workers.slice(0, 8).map((row) => ({ name: row.name, purpose: row.purpose.slice(0, 180) })),
          history: prior.slice(-8, -1).map((row) => ({ role: row.role === "you" ? "user" as const : "assistant" as const, text: row.text.slice(0, 800) })),
        },
      });
      if (!answer.ok) throw new Error(answer.error);
      setMsgs((rows) => [
        ...rows,
        { id: `${now}-agent`, role: "agent", text: answer.text, at: Date.now(), model: answer.model, trace: answer.trace, proposal: answer.proposal },
      ]);
    } catch (error) {
      setMsgs((rows) => [
        ...rows,
        { id: `${now}-miss`, role: "agent", text: error instanceof Error ? error.message : "I didn't get that out.", at: Date.now(), model: "desk" },
      ]);
    } finally {
      setAsking(false);
      box.current?.focus();
    }
  }

  const cap = spendCap();
  const priced = names.filter((row) => row.venue === "prestocks" && row.last > 0 && row.mark > 0);
  const cheap = [...priced].sort((a, b) => (a.premium ?? 0) - (b.premium ?? 0)).slice(0, 3);
  const rich = [...priced].sort((a, b) => (b.premium ?? 0) - (a.premium ?? 0)).slice(0, 3);

  function queueName(symbol: string, side: "buy" | "sell", last: number, premium: number | null, liquidity: number) {
    const room = liquidity > 0 ? Math.floor(liquidity * 0.02 * 100) / 100 : cap;
    const usd = Math.min(25, cap, room);
    const now = Date.now();
    if (!(usd >= 1)) {
      setMsgs((rows) => [...rows, { id: `${now}-miss`, role: "agent", text: `${symbol}'s pool is too thin for a $1 trade. Nothing queued.`, at: now }]);
      return;
    }
    const why = premium == null ? `${symbol} at $${last}` : `${symbol} is ${premium >= 0 ? "+" : ""}${(premium * 100).toFixed(1)}% versus the mark.`;
    setMsgs((rows) => [
      ...rows,
      { id: `${now}-you`, role: "you", text: `${side === "buy" ? "Buy" : "Sell"} ${symbol}`, at: now },
      {
        id: `${now}-agent`,
        role: "agent",
        text: `Queued $${usd} ${side} of ${symbol}. Two percent of the pool is the most this size will take. I did not sign.`,
        at: now + 1,
        proposal: { symbol, side, usd, why },
      },
    ]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#070a08] text-white">
      <header className="border-b border-white/10 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[15px] font-semibold">Agents</p>
            <p className="text-[11px] text-white/40">Cap ${cap}. A queue is not a signature.</p>
          </div>
          <button type="button" onClick={() => onOpenDesk("any")} className="h-8 rounded-full bg-white px-3 text-xs font-semibold text-black">New</button>
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {workers.map((row) => {
            const moves = row.category === "markets" || row.maxUsd > 0 || Boolean(row.queue);
            return (
              <button key={row.id} type="button" onClick={() => onOpenAgent(row.id)} className="glass-dark shrink-0 rounded-2xl px-3 py-2 text-left">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span className={cn("h-1.5 w-1.5 rounded-full", row.queue ? "bg-[#d7e36a]" : "bg-emerald-400")} />
                  {row.name}
                </span>
                {moves ? <span className="mt-1 inline-block rounded-full bg-[#d7e36a] px-2 py-0.5 text-[10px] font-semibold text-black">Moves money</span> : <span className="mt-1 block text-[10px] text-white/35">{row.category}</span>}
              </button>
            );
          })}
          <button type="button" onClick={() => onOpenDesk("floor")} className="shrink-0 rounded-2xl border border-white/10 px-3 py-2 text-sm">Floor</button>
          <button type="button" onClick={() => onOpenDesk("trade")} className="shrink-0 rounded-2xl border border-[#d7e36a]/40 px-3 py-2 text-sm text-[#d7e36a]">Trading</button>
          <button type="button" onClick={() => onOpenDesk("forge")} className="shrink-0 rounded-2xl border border-white/10 px-3 py-2 text-sm">Forge</button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <AgentSolo names={names} workers={workers} owner={owner} busy={busy} onSign={onSign} />
        {msgs.length === 0 ? (
          <div>
            <p className="text-[11px] tracking-[0.18em] text-[#9dcc8a] uppercase">Money desk</p>
            <h1 className="mt-1 text-[28px] leading-none font-semibold tracking-tight">Ask the desk.</h1>
            <p className="mt-2 max-w-sm text-sm text-white/45">It can read the book and queue inside ${Math.min(25, cap)}. You still sign. A send needs an address in the sentence.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {["What is cheap versus the mark?", "What can you do before I sign?", "Read the cap."].map((line) => (
                <button key={line} type="button" onClick={() => void send(line)} className="rounded-full border border-[#1a3d2a] bg-[#0e2418] px-3 py-2 text-left text-xs text-[#d7f5c4]">
                  {line}
                </button>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <BookCol title="Cheap" rows={cheap} side="buy" onQueue={queueName} />
              <BookCol title="Rich" rows={rich} side="sell" onQueue={queueName} />
            </div>
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          {msgs.map((msg, i) => {
            const showTime = i === 0 || msgs[i - 1].at < msg.at - 5 * 60 * 1000;
            const mine = msg.role === "you";
            return (
              <div key={msg.id}>
                {showTime ? <p className="py-2 text-center text-[11px] text-white/35">{clock(msg.at)}</p> : null}
                <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[80%] rounded-[18px] px-3 py-2 text-[16px] leading-snug ${mine ? "glass-dark rounded-br-md text-[#f3fff0]" : "rounded-bl-md border border-[#1a3d2a] bg-[#0e2418] text-[#d7f5c4]"}`}>
                    {msg.text}
                  </div>
                </div>
                {!mine && msg.trace && msg.trace.length > 0 ? (
                  <button type="button" onClick={() => setOpenTrace(openTrace === msg.id ? null : msg.id)} className="mt-1 ml-1 text-left text-[11px] text-white/35">
                    {openTrace === msg.id ? msg.trace.map((step) => `${step.tool}: ${step.detail}`).join(" · ") : msg.trace.map((step) => step.tool).join(" · ")}
                    {msg.model === "grok-4.5" ? "" : ""}
                  </button>
                ) : null}
                {!mine && msg.proposal ? (
                  <div className="glass-dark mt-2 ml-1 w-[min(100%,20rem)] overflow-hidden rounded-[22px]">
                    <div className="px-4 pt-4">
                      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">{msg.proposal.side === "send" ? "Send USDC" : msg.proposal.side === "buy" ? "Buy" : "Sell"}</p>
                      <p className="mt-1 font-mono text-4xl tabular-nums">${msg.proposal.usd}</p>
                      <p className="mt-1 text-sm font-semibold">{msg.proposal.side === "send" ? `${msg.proposal.to?.slice(0, 4)}…${msg.proposal.to?.slice(-4)}` : msg.proposal.symbol}</p>
                      <p className="mt-2 text-xs leading-relaxed text-white/45">{msg.proposal.why}</p>
                    </div>
                    <button type="button" disabled={busy} onClick={() => onSign(msg.proposal as Proposal)} className="mt-4 h-12 w-full bg-white text-sm font-semibold text-black disabled:opacity-40">
                      {busy ? "Waiting on the wallet" : "Sign"}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
          {asking ? (
            <div className="flex justify-start">
              <div className="desk-think rounded-[18px] rounded-bl-md border border-[#1a3d2a] bg-[#0e2418] px-4 py-3 text-[#8fb89a]" aria-label="The desk is writing">
                <span /><span /><span />
              </div>
            </div>
          ) : null}
          {workers.length > 0 && msgs.length === 0 ? (
            <div className="mt-4 flex gap-2 overflow-x-auto">
              {workers.slice(0, 6).map((row) => (
                <button key={row.id} type="button" onClick={() => onOpenAgent(row.id)} className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs">{row.name}</button>
              ))}
            </div>
          ) : null}
          <div ref={end} />
        </div>
      </div>
      <form
        className="flex items-end gap-2 border-t border-white/10 px-2 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={box}
          value={draft}
          rows={1}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="Buy a name, or send $5 to an address"
          className="glass-dark max-h-28 min-h-11 flex-1 resize-none rounded-full px-4 py-2.5 text-[16px] outline-none placeholder:text-[#6f947c]"
        />
        <button type="submit" disabled={!draft.trim() || asking} aria-label="Send" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#c6f56a] text-lg font-semibold text-[#10210c] disabled:opacity-40">↑</button>
      </form>
    </div>
  );
}

function BookCol({
  title,
  rows,
  side,
  onQueue,
}: {
  title: string;
  rows: { symbol: string; last: number; premium?: number | null; liquidity: number }[];
  side: "buy" | "sell";
  onQueue: (symbol: string, side: "buy" | "sell", last: number, premium: number | null, liquidity: number) => void;
}) {
  return (
    <section className="glass-dark rounded-[20px] p-3">
      <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">{title}</p>
      <ul className="mt-2 space-y-2">
        {rows.map((row) => (
          <li key={row.symbol}>
            <button type="button" onClick={() => onQueue(row.symbol, side, row.last, row.premium ?? null, row.liquidity)} className="w-full text-left">
              <span className="block text-sm font-semibold">{row.symbol}</span>
              <span className="block font-mono text-xs text-white/45">{row.premium == null ? "—" : `${row.premium >= 0 ? "+" : ""}${(row.premium * 100).toFixed(1)}%`}</span>
            </button>
          </li>
        ))}
        {rows.length === 0 ? <li className="text-xs text-white/35">No print.</li> : null}
      </ul>
    </section>
  );
}
