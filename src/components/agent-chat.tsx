import { useEffect, useRef, useState } from "react";
import { askDesk, deskRead } from "@/lib/agent-talk";
import { askLocal } from "@/lib/local-model";
import { askOwn } from "@/lib/own-model";
import { modelLabel, noteModelTurn, readModel, type ModelLane } from "@/lib/model-lane";
import { spendCap } from "@/lib/spend-cap";
import { ModelSheet } from "@/components/model-sheet";
import type { HouseListing } from "@/lib/sol-house";
import type { Worker } from "@/lib/agent-workspace";
import type { StudioDesk } from "@/components/agent-studio";

type Proposal = { symbol: string; side: "buy" | "sell" | "send"; usd: number; why: string; to?: string; memo?: string };
type Trace = { tool: string; detail: string };
type Msg = {
  id: string;
  role: "you" | "agent";
  text: string;
  at: number;
  model?: string;
  usd?: number;
  trace?: Trace[];
  proposal?: Proposal | null;
  image?: string;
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
  onTools,
}: {
  names: HouseListing[];
  workers: Worker[];
  busy: boolean;
  owner: string;
  onOpenDesk: (desk: StudioDesk) => void;
  onOpenAgent: (id: string) => void;
  onSign: (row: Proposal) => void;
  onTools: () => void;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [models, setModels] = useState(false);
  const [lane, setLane] = useState<ModelLane>({ provider: "senda", model: "grok-4.5" });
  const [openTrace, setOpenTrace] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [shot, setShot] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setMsgs(load());
    const sync = () => setLane(readModel());
    sync();
    window.addEventListener("senda-model", sync);
    return () => window.removeEventListener("senda-model", sync);
  }, []);

  useEffect(() => {
    if (msgs.length) window.localStorage.setItem(KEY, JSON.stringify(msgs.slice(-40).map(({ image: _image, ...row }) => row)));
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs, asking]);

  async function send(textIn?: string) {
    const text = (textIn ?? draft).trim();
    if (!text || asking) return;
    const now = Date.now();
    const spoken = shot ? `${text}\n\nAn image is attached. Read the words. You cannot see the picture.` : text;
    const mine: Msg = { id: `${now}-you`, role: "you", text, at: now, image: shot || undefined };
    const prior = [...msgs, mine];
    setMsgs(prior);
    setDraft("");
    setShot(null);
    setAsking(true);
    try {
      const picked = readModel();
      const book = names.filter((row) => row.symbol && row.last > 0).slice(0, 24).map((row) => ({
        symbol: row.symbol,
        last: row.last,
        premium: row.premium ?? null,
        change24h: row.change24h ?? null,
        liquidity: row.liquidity > 0 ? row.liquidity : undefined,
      }));
      const seats = workers.slice(0, 8).map((row) => ({ name: row.name, purpose: row.purpose.slice(0, 180) }));
      if (picked.provider === "local") {
        const words = await askLocal(picked.model, spoken);
        const queued = deskRead(text, book, spendCap(), seats);
        setMsgs((rows) => [
          ...rows,
          { id: `${now}-agent`, role: "agent", text: words, at: Date.now(), model: picked.model, usd: 0, trace: queued.trace, proposal: queued.proposal },
        ]);
        return;
      }
      if (picked.provider === "own" && picked.private) {
        const quiet = await askOwn({
          base: picked.base,
          model: picked.model,
          key: picked.key,
          text,
          history: prior.slice(-8, -1).map((row) => ({ role: row.role === "you" ? "user" as const : "assistant" as const, text: row.text })),
        });
        if (!quiet.ok) throw new Error(quiet.error);
        setMsgs((rows) => [
          ...rows,
          { id: `${now}-agent`, role: "agent", text: quiet.text, at: Date.now(), model: picked.model, usd: 0 },
        ]);
        return;
      }
      const answer = await askDesk({
        data: {
          text: spoken,
          cap: spendCap(),
          book,
          agents: seats,
          history: prior.slice(-8, -1).map((row) => ({ role: row.role === "you" ? "user" as const : "assistant" as const, text: row.text.slice(0, 800) })),
          lane: picked.provider === "own" ? picked : { provider: "senda", model: picked.model },
        },
      });
      if (!answer.ok) throw new Error(answer.error);
      if (answer.provider === "senda") noteModelTurn(answer.model, answer.usd);
      setMsgs((rows) => [
        ...rows,
        { id: `${now}-agent`, role: "agent", text: answer.text, at: Date.now(), model: answer.model, usd: answer.usd, trace: answer.trace, proposal: answer.proposal },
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
  const start: Array<[string, string]> = [
    ["Scout the field", "Brief me on the book. What is cheap versus the mark, and what is rich. Do not sign."],
    ["Build a proposal", "Write one money proposal inside the cap. Size it. Do not sign."],
    ["Review the risk", "Review what is open and name the risk. Do not move anything."],
    ["Session receipt", "Summarize what is queued and what still needs my signature."],
  ];
  const bench: Array<[string, StudioDesk, string]> = [
    ["Scout", "floor", "Reads the book"],
    ["Trader", "trade", "Builds the order. You sign"],
    ["Risk", "harness", "Holds the cap"],
    ["Sentinel", "play", "Watches the sentence"],
  ];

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
      <header className="flex items-center justify-between px-4 py-2">
        <div>
          <p className="text-[15px] font-semibold tracking-tight">Agents</p>
          <button type="button" onClick={() => setModels(true)} className="text-[11px] font-semibold text-[#d6ff4a]">{modelLabel(lane)}</button>
        </div>
        <button type="button" onClick={onTools} className="h-8 rounded-full bg-white/10 px-3 text-xs font-semibold text-white/80">Tools</button>
      </header>
      <ModelSheet open={models} onClose={() => setModels(false)} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {msgs.length === 0 ? (
          <div className="mx-auto flex max-w-lg flex-col items-center pt-6 text-center">
            <h1 className="font-display text-[2rem] leading-none tracking-tight">How can I help?</h1>
            <p className="mt-3 max-w-sm text-sm text-white/45">Grok is connected. A turn on Senda's model is priced. You still sign. Open the model name to use yours instead.</p>
            <div className="mt-6 grid w-full grid-cols-2 gap-2 text-left">
              {start.map(([title, line]) => (
                <button key={title} type="button" onClick={() => void send(line)} className="glass-ink rounded-2xl p-3">
                  <span className="block text-sm font-semibold">{title}</span>
                  <span className="mt-1 block text-xs leading-snug text-white/40">{line.slice(0, 72)}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 flex w-full gap-2 overflow-x-auto text-left">
              {bench.map(([name, desk, line]) => (
                <button key={name} type="button" onClick={() => onOpenDesk(desk)} className="glass-dark shrink-0 rounded-2xl px-3 py-2">
                  <span className="block text-sm font-semibold">{name}</span>
                  <span className="block text-[11px] text-white/40">{line}</span>
                </button>
              ))}
              {workers.slice(0, 4).map((row) => (
                <button key={row.id} type="button" onClick={() => onOpenAgent(row.id)} className="glass-dark shrink-0 rounded-2xl px-3 py-2">
                  <span className="block text-sm font-semibold">{row.name}</span>
                  <span className="block text-[11px] text-white/40">Yours</span>
                </button>
              ))}
            </div>
            <div className="mt-4 w-full rounded-[22px] border border-white/10 px-4 py-3 text-left">
              <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Desk loaded</p>
              <p className="mt-1 text-sm text-white/70">This model can read the book, read the cap, queue a buy or a sell, and queue a USDC send. The whole desk is one call, map then platform. A handle is paid on Pay. It cannot sign.</p>
            </div>
            <div className="mt-4 grid w-full grid-cols-2 gap-2 text-left">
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
                    {msg.image ? <img src={msg.image} alt="" className="mb-2 max-h-40 rounded-xl" /> : null}
                    {msg.text}
                  </div>
                </div>
                {!mine && msg.model ? <p className="ml-1 mt-0.5 text-[10px] text-white/35">{msg.model}{msg.usd ? ` · $${msg.usd.toFixed(2)}` : " · your key"}</p> : null}
                {!mine && msg.trace && msg.trace.length > 0 ? (
                  <button type="button" onClick={() => setOpenTrace(openTrace === msg.id ? null : msg.id)} className="mt-1 ml-1 text-left text-[11px] text-white/35">
                    {openTrace === msg.id ? msg.trace.map((step) => `${step.tool}: ${step.detail}`).join(" · ") : msg.trace.map((step) => step.tool).join(" · ")}
                    {msg.model === "grok-4.5" ? "" : ""}
                  </button>
                ) : null}
                {!mine && msg.proposal ? (
                  <SignCard
                    msgId={msg.id}
                    proposal={msg.proposal}
                    busy={busy}
                    cap={spendCap()}
                    shown={sizes[msg.id] ?? String(msg.proposal.usd)}
                    onShown={(value) => setSizes((cur) => ({ ...cur, [msg.id]: value }))}
                    onSign={onSign}
                  />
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
        <label className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 text-xs font-semibold text-white/70">
          Img
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              if (file.size > 1_500_000) return;
              const reader = new FileReader();
              reader.onload = () => setShot(typeof reader.result === "string" ? reader.result : null);
              reader.readAsDataURL(file);
            }}
          />
        </label>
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
        {shot ? <img src={shot} alt="" className="mb-1 h-9 w-9 rounded-lg object-cover" /> : null}
        <button type="submit" disabled={!draft.trim() || asking} aria-label="Send" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#c6f56a] text-lg font-semibold text-[#10210c] disabled:opacity-40">↑</button>
      </form>
    </div>
  );
}

function SignCard({
  proposal,
  busy,
  cap,
  shown,
  onShown,
  onSign,
}: {
  msgId: string;
  proposal: Proposal;
  busy: boolean;
  cap: number;
  shown: string;
  onShown: (value: string) => void;
  onSign: (row: Proposal) => void;
}) {
  const n = Math.round(Number(shown) * 100) / 100;
  const ok = n >= 1 && n <= cap;
  return (
    <div className="glass-dark mt-2 ml-1 w-[min(100%,20rem)] overflow-hidden rounded-[22px]">
      <div className="px-4 pt-4">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">{proposal.side === "send" ? "Send USDC" : proposal.side === "buy" ? "Buy" : "Sell"}</p>
        <label className="mt-2 flex items-center gap-1">
          <span className="font-mono text-2xl text-white/50">$</span>
          <input
            inputMode="decimal"
            value={shown}
            onChange={(event) => onShown(event.target.value.replace(/[^0-9.]/g, ""))}
            className="w-full bg-transparent font-mono text-4xl tabular-nums outline-none"
          />
        </label>
        <div className="mt-2 flex gap-2">
          {[1, 5, 25].filter((step) => step <= cap).map((step) => (
            <button key={step} type="button" onClick={() => onShown(String(step))} className="h-8 rounded-full bg-white/10 px-3 text-xs font-semibold">${step}</button>
          ))}
        </div>
        <p className="mt-2 text-sm font-semibold">{proposal.side === "send" ? `${proposal.to?.slice(0, 4)}…${proposal.to?.slice(-4)}` : proposal.symbol}</p>
        <p className="mt-2 text-xs leading-relaxed text-white/45">{proposal.why}</p>
        <p className="mt-2 text-[11px] text-white/35">{ok ? `Signs $${n.toFixed(2)}. Cap $${cap}.` : n > cap ? `Over the $${cap} cap.` : "The smallest sign is $1."}</p>
      </div>
      <button
        type="button"
        disabled={busy || !ok}
        onClick={() => onSign({ ...proposal, usd: n })}
        className="mt-4 h-12 w-full bg-white text-sm font-semibold text-black disabled:opacity-40"
      >
        {busy ? "Waiting on the wallet" : `Sign $${ok ? n.toFixed(2) : ""}`}
      </button>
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
