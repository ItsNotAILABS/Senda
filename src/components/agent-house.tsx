import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  DRAWDOWN_STOP,
  LIVE_DAY,
  LIVE_ORDER,
  PAPER_TO_LIVE,
  armLive,
  bookDrawdown,
  disarmLive,
  holdHouse,
  houseHeld,
  liveArmed,
  paperFillCount,
  spentToday,
} from "@/lib/agent-cage";
import { dropEnvelope, listEnvelopes, patchEnvelope, type Envelope } from "@/lib/agent-envelope";
import { dropPaperAgent, hirePaperAgent, listPaperAgents, listPaperFills, patchPaperAgent, recordPaperFill, type PaperAgent, type PaperRule } from "@/lib/paper-book";
import { dropWorker, listWorkers, patchWorker, type Worker } from "@/lib/agent-workspace";
import { liveSeats } from "@/lib/wallets";
import { formatUsd, type HouseListing } from "@/lib/sol-house";
import { cn } from "@/lib/utils";

type Row = {
  key: string;
  name: string;
  lane: string;
  state: string;
  on: boolean;
  pause: () => void;
  stop: () => void;
};

const RULES: { id: PaperRule; label: string }[] = [
  { id: "cheap", label: "Buy under the mark" },
  { id: "rich", label: "Sell over the mark" },
  { id: "either", label: "Either side" },
];

function hit(rule: PaperRule, premium: number | null): "buy" | "sell" | null {
  if (premium == null) return null;
  if ((rule === "cheap" || rule === "either") && premium <= -0.01) return "buy";
  if ((rule === "rich" || rule === "either") && premium >= 0.01) return "sell";
  return null;
}

export function AgentHouse({
  names,
  onChat,
  onTrade,
}: {
  names: HouseListing[];
  onChat: () => void;
  onTrade: () => void;
}) {
  const book = useMemo(() => names.filter((n) => n.last > 0 && n.symbol), [names]);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [rule, setRule] = useState<PaperRule>("cheap");
  const [size, setSize] = useState(25);

  useEffect(() => {
    const read = () => setSnap(readSnap());
    read();
    const id = window.setInterval(read, 4000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!symbol && book[0]) setSymbol(book[0].symbol);
  }, [book, symbol]);

  function refresh() {
    setSnap(readSnap());
  }

  const workers = snap?.workers ?? [];
  const paper = snap?.paper ?? [];
  const contracts = snap?.contracts ?? [];
  const fills = snap?.fills ?? [];
  const seats = snap?.seats ?? [];
  const coffers = snap?.coffers ?? [];
  const wallets = new Set([...seats, ...coffers]);
  const held = snap?.held ?? false;
  const armed = snap?.armed ?? false;
  const spent = snap?.spent ?? 0;
  const dd = snap?.dd ?? 0;
  const fillsN = snap?.fillsN ?? 0;

  const rows: Row[] = [
    ...workers.map((row) => workerRow(row)),
    ...paper.map((row) => paperRow(row)),
    ...contracts.map((row) => contractRow(row)),
  ];

  function hire() {
    const picked = book.find((n) => n.symbol === symbol);
    if (!picked || picked.mint.length < 32) {
      toast.error("That name is not on the live book.");
      return;
    }
    hirePaperAgent({
      name: name.trim() || picked.symbol,
      symbol: picked.symbol,
      mint: picked.mint,
      rule,
      size,
    });
    setName("");
    toast.success(`${picked.symbol} is on the paper tape. It fills at the live print. It does not sign.`);
    refresh();
  }

  function runPaper() {
    let n = 0;
    for (const agent of listPaperAgents()) {
      if (!agent.armed) continue;
      const row = book.find((item) => item.symbol === agent.symbol);
      const side = hit(agent.rule, row?.premium ?? null);
      if (!row || !(row.last > 0) || !side) continue;
      recordPaperFill({ agentId: agent.id, agent: agent.name, symbol: row.symbol, side, usd: agent.size, px: row.last });
      n += 1;
    }
    toast.message(n ? `${n} paper ${n === 1 ? "fill" : "fills"} at the live print. Nothing was signed.` : "No armed paper book is through its mark.");
    refresh();
  }

  function arm() {
    const verdict = armLive();
    toast[verdict.ok ? "success" : "message"](verdict.line);
    refresh();
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] tracking-[0.22em] text-accent uppercase">House</p>
          <h1 className="mt-1 font-display text-3xl tracking-tight">Agents on this device</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            holdHouse(!held);
            toast.message(held ? "The house is open. Caps still hold." : "The house is paused. Nothing moves.");
            refresh();
          }}
          className={cn("h-10 shrink-0 rounded-full px-4 text-sm font-semibold", held ? "bg-down text-down-fg" : "bg-white text-black")}
        >
          {held ? "Resume" : "Pause house"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat n={wallets.size} label="Wallets" line={wallets.size ? `${seats.length} connected, ${coffers.length} agent` : "None connected"} />
        <Stat n={workers.length} label="Agents" line={`${workers.filter((w) => w.status === "active").length} running`} />
        <Stat n={paper.length + contracts.length} label="Books" line={`${paper.length} paper, ${contracts.length} contracts`} />
        <Stat n={fillsN} label="Paper fills" line={armed ? "Live armed" : `${Math.min(fillsN, PAPER_TO_LIVE)} of ${PAPER_TO_LIVE} to arm`} />
      </div>

      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-4">
        <p className="font-mono text-[11px] tracking-[0.18em] text-accent uppercase">Risk the model cannot change</p>
        <ul className="mt-3 space-y-2 text-sm">
          <li className="flex justify-between gap-3"><span>Live order</span><span className="font-mono">${LIVE_ORDER}</span></li>
          <li className="flex justify-between gap-3"><span>Day, all agents</span><span className="font-mono">${spent.toFixed(0)} of ${LIVE_DAY}</span></li>
          <li className="flex justify-between gap-3"><span>Drawdown stop</span><span className="font-mono">{(dd * 100).toFixed(1)}% / {(DRAWDOWN_STOP * 100).toFixed(0)}%</span></li>
          <li className="flex justify-between gap-3"><span>Withdraw</span><span className="font-mono text-down">Locked</span></li>
          <li className="flex justify-between gap-3"><span>Live money</span><span className="font-mono">{armed ? "Armed by you" : "Paper"}</span></li>
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-white/45">
          An agent can swap and can pay inside these caps. It cannot cash out. A chat cannot raise a cap, arm live, or lift a pause.
          Counts are this device. A zero is the count.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={arm} className="h-10 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg">Arm live</button>
          <button type="button" onClick={() => { disarmLive(); toast.message("Live is off. The next order stays on paper."); refresh(); }} className="h-10 rounded-full bg-white/10 px-4 text-sm text-white/80">Back to paper</button>
          <button type="button" onClick={onTrade} className="h-10 rounded-full bg-white/10 px-4 text-sm text-white/80">Tape</button>
          <button type="button" onClick={onChat} className="h-10 rounded-full bg-white/10 px-4 text-sm text-white/80">Chat</button>
        </div>
      </section>

      <section className="rounded-3xl border border-white/10 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] tracking-[0.18em] text-white/50 uppercase">Paper book</p>
          <button type="button" onClick={runPaper} className="h-8 rounded-full bg-white px-3 text-xs font-semibold text-black">Mark the tape</button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-white/45">
          A paper fill uses the live print and stays on this tape. Five fills, then you arm live. The arena at paper-arena.senda-ai.trade is the same idea. Graduation is this switch, not a second product.
        </p>
        <div className="mt-3 grid gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="h-11 rounded-2xl border border-white/10 bg-black/40 px-3 text-sm outline-none" />
          <div className="grid grid-cols-2 gap-2">
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="h-11 rounded-2xl border border-white/10 bg-black/40 px-3 text-sm outline-none">
              {book.slice(0, 80).map((row) => (
                <option key={row.mint || row.symbol} value={row.symbol}>{row.symbol}</option>
              ))}
            </select>
            <select value={rule} onChange={(e) => setRule(e.target.value as PaperRule)} className="h-11 rounded-2xl border border-white/10 bg-black/40 px-3 text-sm outline-none">
              {RULES.map((row) => (
                <option key={row.id} value={row.id}>{row.label}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            {[10, 25, 50, 100].map((n) => (
              <button key={n} type="button" onClick={() => setSize(n)} className={cn("h-10 flex-1 rounded-full text-sm", size === n ? "bg-white text-black" : "bg-white/10 text-white/70")}>${n}</button>
            ))}
          </div>
          <button type="button" onClick={hire} className="h-11 rounded-full bg-accent text-sm font-semibold text-accent-fg">Put it on paper</button>
        </div>
      </section>

      <section>
        <p className="px-1 font-mono text-[11px] tracking-[0.18em] text-white/50 uppercase">Roster</p>
        <ul className="mt-2 divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10">
          {rows.length === 0 ? <li className="px-4 py-6 text-sm text-white/45">No agent on this device yet. Put one on paper. It will show here with a pause and a stop.</li> : null}
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-3 px-4 py-3">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", row.on && !held ? "bg-accent" : "bg-white/25")} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{row.name}</span>
                <span className="block truncate text-[11px] text-white/40">{row.lane} · {held ? "House paused" : row.state}</span>
              </span>
              <button type="button" onClick={() => { row.pause(); refresh(); }} className="h-8 rounded-full bg-white/10 px-3 text-xs">{row.on ? "Pause" : "Run"}</button>
              <button type="button" onClick={() => { row.stop(); toast.message(`${row.name} is off the roster.`); refresh(); }} className="h-8 rounded-full px-2 text-xs text-down">Stop</button>
            </li>
          ))}
        </ul>
        {fills.length ? (
          <ul className="mt-3 space-y-1 px-1">
            {fills.slice(0, 5).map((fill) => {
              const mark = book.find((n) => n.symbol === fill.symbol)?.last || 0;
              const pnl = mark > 0 && fill.px > 0 ? ((mark - fill.px) / fill.px) * (fill.side === "buy" ? fill.usd : -fill.usd) : null;
              return (
                <li key={fill.id} className="flex justify-between gap-3 text-xs text-white/50">
                  <span>{fill.agent} {fill.side} {fill.symbol}</span>
                  <span className="font-mono">{formatUsd(fill.usd)}{pnl == null ? "" : ` ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}`}</span>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

type Snap = {
  workers: Worker[];
  paper: PaperAgent[];
  contracts: Envelope[];
  fills: ReturnType<typeof listPaperFills>;
  seats: string[];
  coffers: string[];
  held: boolean;
  armed: boolean;
  spent: number;
  dd: number;
  fillsN: number;
};

function readSnap(): Snap {
  const workers = listWorkers();
  return {
    workers,
    paper: listPaperAgents(),
    contracts: listEnvelopes(),
    fills: listPaperFills(),
    seats: liveSeats().map((seat) => seat.address),
    coffers: workers.map((row) => row.coffer?.address || "").filter(Boolean),
    held: houseHeld(),
    armed: liveArmed(),
    spent: spentToday(),
    dd: bookDrawdown(),
    fillsN: paperFillCount(),
  };
}

function Stat({ n, label, line }: { n: number; label: string; line: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/30 px-3 py-3">
      <p className="font-display text-3xl tracking-tight">{n}</p>
      <p className="text-xs font-medium">{label}</p>
      <p className="mt-1 text-[11px] leading-snug text-white/40">{line}</p>
    </div>
  );
}

function workerRow(row: Worker): Row {
  const on = row.status === "active";
  return {
    key: `w:${row.id}`,
    name: row.name,
    lane: row.coffer ? `Agent wallet ${row.coffer.address.slice(0, 4)}…` : "Your wallet signs",
    state: on ? (row.queue ? `Queued ${row.queue.side} $${row.queue.usd}` : "Running") : "Paused",
    on,
    pause: () => patchWorker(row.id, { status: on ? "paused" : "active" }),
    stop: () => dropWorker(row.id),
  };
}

function paperRow(row: PaperAgent): Row {
  return {
    key: `p:${row.id}`,
    name: row.name,
    lane: `Paper ${row.symbol}`,
    state: row.armed ? `$${row.size} ${row.rule}` : "Paused",
    on: row.armed,
    pause: () => patchPaperAgent(row.id, { armed: !row.armed }),
    stop: () => dropPaperAgent(row.id),
  };
}

function contractRow(row: Envelope): Row {
  const on = row.armed !== false;
  return {
    key: `e:${row.id}`,
    name: row.name,
    lane: `Contract $${row.maxUsd}`,
    state: on ? (row.queue ? "Queued" : "Armed") : "Paused",
    on,
    pause: () => patchEnvelope(row.id, { armed: !on }),
    stop: () => dropEnvelope(row.id),
  };
}
