import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { askDesk, deskRead, type DeskAct, type DeskStrategy } from "@/lib/agent-talk";
import { askLocal } from "@/lib/local-model";
import { askOwn } from "@/lib/own-model";
import { modelLabel, readModel, type ModelLane } from "@/lib/model-lane";
import { setSpendCap, spendCap } from "@/lib/spend-cap";
import { ModelSheet } from "@/components/model-sheet";
import type { HouseListing } from "@/lib/sol-house";
import type { Worker } from "@/lib/agent-workspace";
import type { StudioDesk } from "@/components/agent-studio";
import { parsePay, type CryptoSend, type PayBag } from "@/lib/agent-pay";
import { researchTurn, saveResearch, type ResearchStrategy, type ResearchTurn } from "@/lib/research-book";
import { readDaemon, writeDaemon } from "@/lib/research-daemon";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { readChain } from "@/lib/phantom";
import { printBook } from "@/lib/print-bars";
import { barSpan, pullback } from "@/lib/trade-algo";
import { pocketAsk, sampleTradable } from "@/lib/desk-protocol";
import { UNIVERSE } from "@/lib/universe";
import { AgentTray } from "@/components/agent-tray";
import { AgentComputer } from "@/components/agent-computer";

type Proposal = {
  symbol: string;
  side: "buy" | "sell" | "send";
  usd: number;
  why: string;
  to?: string;
  kind?: CryptoSend["kind"];
  amount?: number;
  mint?: string;
  decimals?: number;
};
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
  research?: ResearchTurn | null;
};
type Thread = { id: string; title: string; msgs: Msg[] };

const BOOK = "senda.agent.threads.v2";
const HARNESS = "senda.harness.token";

function readHarness(): string {
  try {
    return window.localStorage.getItem(HARNESS) || "";
  } catch {
    return "";
  }
}

function keepHarness(token: string | null | undefined) {
  if (!token) return;
  try {
    window.localStorage.setItem(HARNESS, token);
  } catch {
    /* private mode */
  }
}
const BUILD = /\b(strateg|simulat|backtest|pullback|algorithm|algo)\b/i;

function clock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function threadTitle(msgs: Msg[], fallback: string): string {
  const first = msgs.find((row) => row.role === "you")?.text.trim();
  return first ? first.slice(0, 36) : fallback;
}

function loadThreads(agentId = "desk"): Thread[] {
  if (typeof window === "undefined") return [{ id: "main", title: "New chat", msgs: [] }];
  try {
    const raw = JSON.parse(window.localStorage.getItem(`${BOOK}:${agentId}`) || "[]") as Thread[];
    if (Array.isArray(raw) && raw.length) return raw.slice(0, 20);
  } catch {
    /* a bad cache is an empty desk */
  }
  return [{ id: "main", title: "New chat", msgs: [] }];
}

function saveThreads(agentId: string, rows: Thread[]) {
  const slim = rows.slice(0, 20).map((row) => ({
    ...row,
    msgs: row.msgs.slice(-40).map(({ image: _image, ...rest }) => rest),
  }));
  window.localStorage.setItem(`${BOOK}:${agentId}`, JSON.stringify(slim));
}

function asResearch(row: DeskStrategy): ResearchTurn {
  const strategy: ResearchStrategy = {
    id: crypto.randomUUID(),
    name: row.name.slice(0, 32),
    symbol: row.symbol,
    side: row.side,
    usd: row.usd,
    thesis: row.thesis,
    rule: row.rule,
    account: "",
    status: "draft",
    riskPct: 1,
    markPct: null,
    at: Date.now(),
    mint: row.mint,
    sim: row.sim,
  };
  return { findings: [row.thesis], strategy: saveResearch(strategy) };
}

function coinOf(text: string, names: HouseListing[]): { symbol: string; mint: string } | undefined {
  const want = text.toLowerCase();
  const house = [...names].sort((a, b) => b.symbol.length - a.symbol.length).find((row) => want.includes(row.symbol.toLowerCase()));
  if (house?.mint && house.mint.length >= 32) return { symbol: house.symbol, mint: house.mint };
  const board = [...UNIVERSE].sort((a, b) => b.symbol.length - a.symbol.length).find((row) => want.includes(row.symbol.toLowerCase()));
  if (!board) return undefined;
  return { symbol: board.symbol, mint: board.mint };
}

async function attachSim(text: string, research: ResearchTurn, names: HouseListing[]): Promise<ResearchTurn> {
  const strategy = research.strategy;
  if (!strategy) return research;
  const hit = coinOf(`${strategy.symbol} ${text}`, names);
  const mint = hit?.mint && hit.mint.length >= 32 ? hit.mint : "";
  if (!mint) return research;
  try {
    const loaded = await printBook({ data: { mint, span: barSpan(text) } });
    const bars = (loaded.bars || []).filter((bar) => bar.close > 0).map((bar) => ({ time: bar.time, high: bar.high, low: bar.low, close: bar.close }));
    const sim = pullback(bars);
    const trades = sim.ok ? sim.trades : 0;
    const next: ResearchStrategy = {
      ...strategy,
      mint,
      rule: sim.ok && sim.rule ? sim.rule : strategy.rule,
      sim: {
        trades,
        winRate: sim.ok ? sim.winRate : 0,
        expectancyR: sim.ok ? sim.expectancyR : 0,
        profitFactor: sim.ok ? sim.profitFactor : 0,
        maxDdR: sim.ok ? sim.maxDdR : 0,
        tradable: Boolean(sim.ok && sampleTradable(trades, sim.ok ? sim.expectancyR : 0)),
        span: barSpan(text),
      },
    };
    return { ...research, findings: [...research.findings, sim.line], strategy: saveResearch(next) };
  } catch {
    return research;
  }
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
  onMake,
}: {
  names: HouseListing[];
  workers: Worker[];
  busy: boolean;
  owner: string;
  onOpenDesk: (desk: StudioDesk) => void;
  onOpenAgent: (id: string) => void;
  onSign: (row: Proposal) => void;
  onTools: () => void;
  onMake: (name: string, purpose: string) => string;
}) {
  const wallet = useWallet();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [openId, setOpenId] = useState("main");
  const [rail, setRail] = useState(false);
  const [crew, setCrew] = useState(false);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [models, setModels] = useState(false);
  const [lane, setLane] = useState<ModelLane>({ provider: "senda", model: "grok-4.5" });
  const [openTrace, setOpenTrace] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, string>>({});
  const [shot, setShot] = useState<string | null>(null);
  const [mode, setMode] = useState<"desk" | "research">("desk");
  const [withAgent, setWithAgent] = useState("desk");
  const [auto, setAuto] = useState(false);
  const [bag, setBag] = useState<PayBag[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const ready = useRef(false);
  const skipSave = useRef(true);
  const openRef = useRef(openId);
  const agentRef = useRef("desk");
  openRef.current = openId;
  agentRef.current = withAgent;

  useEffect(() => {
    const book = loadThreads();
    setThreads(book);
    setOpenId(book[0]?.id || "main");
    setMsgs(book[0]?.msgs || []);
    ready.current = true;
    const sync = () => setLane(readModel());
    sync();
    window.addEventListener("senda-model", sync);
    const saved = window.sessionStorage.getItem("senda.agent.mode");
    if (saved === "research") setMode("research");
    setAuto(readDaemon().on);
    return () => window.removeEventListener("senda-model", sync);
  }, []);

  useEffect(() => {
    const fromBook: PayBag[] = names.map((row) => ({
      symbol: row.symbol,
      mint: row.mint,
      decimals: row.symbol === "SOL" ? 9 : 0,
      ui: null,
      last: row.last,
    }));
    if (!owner) {
      setBag(fromBook);
      return;
    }
    let live = true;
    readChain(owner)
      .then((row) => {
        if (!live) return;
        const held: PayBag[] = [
          { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", decimals: 9, ui: row.sol, last: fromBook.find((item) => item.symbol === "SOL")?.last ?? null },
          ...row.tokens.map((token) => ({
            symbol: token.symbol,
            mint: token.mint,
            decimals: token.decimals,
            ui: token.ui,
            last: token.symbol === "USDC" || token.symbol === "USDT" ? 1 : fromBook.find((item) => item.mint === token.mint)?.last ?? null,
          })),
        ];
        const extra = fromBook.filter((item) => !held.some((token) => token.symbol.toUpperCase() === item.symbol.toUpperCase()));
        setBag([...held, ...extra]);
      })
      .catch(() => live && setBag(fromBook));
    return () => {
      live = false;
    };
  }, [owner, names]);

  useEffect(() => {
    if (!ready.current) return;
    if (skipSave.current) {
      skipSave.current = false;
      end.current?.scrollIntoView({ block: "end" });
      return;
    }
    setThreads((cur) => {
      const id = openRef.current;
      const next = cur.map((row) => (row.id === id ? { ...row, msgs, title: threadTitle(msgs, row.title) } : row));
      try {
        saveThreads(agentRef.current, next);
      } catch {
        /* private mode */
      }
      return next;
    });
    end.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const job = readDaemon();
      if (!job.on || document.hidden) return;
      if (Date.now() - job.lastAt < job.everyMin * 60_000) return;
      const book = names.map((row) => ({ symbol: row.symbol, last: row.last, premium: row.premium, liquidity: row.liquidity, change24h: row.change24h }));
      const turn = researchTurn("Read the book. Do not sign.", book, spendCap());
      writeDaemon({ ...job, lastAt: Date.now(), lastSymbol: turn.strategy?.symbol || job.lastSymbol });
      if (!turn.findings.length) return;
      setMsgs((rows) => [...rows, { id: `auto-${Date.now()}`, role: "agent", text: turn.findings.join(" "), at: Date.now(), model: "desk", research: turn }]);
    }, 20_000);
    return () => window.clearInterval(id);
  }, [names]);

  function pickThread(id: string) {
    setThreads((cur) => {
      const next = cur.map((row) => (row.id === openRef.current ? { ...row, msgs, title: threadTitle(msgs, row.title) } : row));
      const chosen = next.find((row) => row.id === id);
      setMsgs(chosen?.msgs || []);
      try {
        saveThreads(agentRef.current, next);
      } catch {
        /* private mode */
      }
      return next;
    });
    setOpenId(id);
    if (window.matchMedia("(max-width: 767px)").matches) setRail(false);
  }

  function newThread() {
    const id = String(Date.now());
    const row: Thread = { id, title: "New chat", msgs: [] };
    setThreads((cur) => {
      const kept = cur.map((item) => (item.id === openRef.current ? { ...item, msgs, title: threadTitle(msgs, item.title) } : item));
      const next = [row, ...kept].slice(0, 20);
      try {
        saveThreads(agentRef.current, next);
      } catch {
        /* private mode */
      }
      return next;
    });
    setOpenId(id);
    setMsgs([]);
    if (window.matchMedia("(max-width: 767px)").matches) setRail(false);
  }

  function openAgent(id: string) {
    const kept = threads.map((item) => (item.id === openRef.current ? { ...item, msgs, title: threadTitle(msgs, item.title) } : item));
    try {
      saveThreads(agentRef.current, kept);
    } catch {
      /* private mode */
    }
    const next = loadThreads(id);
    const first = next[0] ?? { id: `${id}-main`, title: "New chat", msgs: [] };
    if (!next.length) {
      try {
        saveThreads(id, [first]);
      } catch {
        /* private mode */
      }
    }
    agentRef.current = id;
    setWithAgent(id);
    setThreads(next.length ? next : [first]);
    setOpenId(first.id);
    setMsgs(first.msgs);
  }

  async function send(textIn?: string) {
    const text = (textIn ?? draft).trim();
    if (!text || asking) return;
    const now = Date.now();
    const spokenBase = shot ? `${text}\n\nAn image is attached. Read the words. You cannot see the picture.` : text;
    const build = BUILD.test(text);
    let research = mode === "research" || build
      ? researchTurn(
          text,
          names.map((row) => ({ symbol: row.symbol, last: row.last, premium: row.premium, liquidity: row.liquidity, change24h: row.change24h })),
          spendCap(),
        )
      : null;
    if (build && research) research = await attachSim(text, research, names);
    const spoken = research
      ? `Use this book and this simulation. Do not invent a price. Do not sign. Phantom signs.\n${research.strategy ? `${research.strategy.thesis} ${research.strategy.rule}` : research.findings.join(" ")}\n${spokenBase}`
      : spokenBase;
    const line = (body: string) => {
      if (!research) return body;
      const missed = body.startsWith("Say a name") || /did not answer|not on this server|Grok is not/i.test(body);
      if (!missed) return body;
      return research.strategy
        ? [...research.findings, research.strategy.thesis, research.strategy.rule].join(" ")
        : research.findings.join(" ");
    };
    const mine: Msg = { id: `${now}-you`, role: "you", text, at: now, image: shot || undefined };
    const prior = [...msgs, mine];
    setMsgs(prior);
    setDraft("");
    setShot(null);
    setAsking(true);
    const pay = parsePay(text, { bag, cap: spendCap() });
    if (pay && !("error" in pay)) {
        const note: Msg = {
          id: `${now}-agent`,
          role: "agent",
          text: `Queued ${pay.amount} ${pay.symbol}. Phantom still has to sign.`,
          at: now + 1,
          proposal: { symbol: pay.symbol, side: "send", usd: pay.usd || pay.amount, why: pay.why, to: pay.to, kind: pay.kind, amount: pay.amount, mint: pay.mint, decimals: pay.decimals },
        };
      setMsgs((rows) => [...rows, note]);
      setAsking(false);
      return;
    }
    const held = bag.flatMap((row) => {
      if (row.ui == null || !(row.ui > 0)) return [];
      const last = row.symbol === "USDC" || row.symbol === "USDT" ? 1 : row.last;
      if (!(last && last > 0)) return [];
      return [{ symbol: row.symbol, usd: Math.round(row.ui * last * 100) / 100 }];
    }).slice(0, 16);
    const snap = {
      holdings: held,
      pockets: wallet.w.vaults.map((row) => ({ name: row.name, ccy: row.ccy, balance: row.balance })),
    };
    const runAct = (act: DeskAct | null | undefined) => {
      if (!act) return;
      if (act.do === "cap") {
        setSpendCap(act.usd);
        toast.success(`Send cap is $${act.usd}.`);
      }
      if (act.do === "pocket") {
        const opened = wallet.openVault(act.name, "USD");
        if (!opened.ok) toast.error(opened.error || "The pocket did not open.");
        else toast.success(`${act.name} is open under Pockets.`);
      }
      if (act.do === "agent") onMake(act.name, act.purpose);
    };
    try {
      const picked = readModel();
      const book = names.filter((row) => row.symbol && row.last > 0).slice(0, 24).map((row) => ({
        symbol: row.symbol,
        last: row.last,
        premium: row.premium ?? null,
        change24h: row.change24h ?? null,
        liquidity: row.liquidity > 0 ? row.liquidity : undefined,
        mint: row.mint && row.mint.length >= 32 ? row.mint : undefined,
      }));
      const seats = workers.slice(0, 8).map((row) => ({ name: row.name, purpose: row.purpose.slice(0, 180) }));
      if (picked.provider === "local" || (picked.provider === "own" && picked.private)) {
        let paid = false;
        try {
          const { readAccess } = await import("@/lib/grok-meter");
          const row = await readAccess();
          paid = row.boughtCents > 0;
        } catch {
          paid = false;
        }
        if (!paid) {
          setMsgs((rows) => [
            ...rows,
            { id: `${now}-agent`, role: "agent", text: "A model on this phone, or a key you bring, is on a paid account. Brief still answers.", at: Date.now(), model: "desk", usd: 0 },
          ]);
          return;
        }
      }
      if (picked.provider === "local") {
        const words = await askLocal(picked.model, spoken);
        const queued = deskRead(text, book, spendCap(), seats, snap);
        runAct(queued.act);
        setMsgs((rows) => [
          ...rows,
          { id: `${now}-agent`, role: "agent", text: line(queued.act ? queued.text : words), at: Date.now(), model: picked.model, usd: 0, trace: queued.trace, proposal: queued.proposal, research },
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
        const queued = deskRead(text, book, spendCap(), seats, snap);
        runAct(queued.act);
        setMsgs((rows) => [
          ...rows,
          { id: `${now}-agent`, role: "agent", text: line(queued.act ? `${quiet.text}\n\n${queued.text}` : quiet.text), at: Date.now(), model: picked.model, usd: 0, research },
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
          pockets: snap.pockets,
          holdings: snap.holdings,
          harness: readHarness(),
          owner,
        },
      });
      keepHarness(answer.harnessToken);
      if (!answer.ok) {
        const local = deskRead(text, book, spendCap(), seats, snap);
        if (local.act || local.proposal) {
          runAct(local.act);
          setMsgs((rows) => [
            ...rows,
            { id: `${now}-agent`, role: "agent", text: `${answer.error}\n\n${local.text}`, at: Date.now(), model: "desk", usd: 0, trace: local.trace, proposal: local.proposal, research },
          ]);
          return;
        }
        throw new Error(answer.error);
      }
      runAct(answer.act);
      if (answer.act?.do !== "pocket") {
        const asked = pocketAsk(text);
        if (asked) runAct({ do: "pocket", name: asked.name, ccy: "USD" });
      }
      const card = answer.strategy ? asResearch(answer.strategy) : research;
      setMsgs((rows) => [
        ...rows,
        { id: `${now}-agent`, role: "agent", text: line(answer.text), at: Date.now(), model: answer.model, usd: answer.usd, trace: answer.trace, proposal: answer.proposal, research: card },
      ]);
    } catch (error) {
      setMsgs((rows) => [
        ...rows,
        { id: `${now}-miss`, role: "agent", text: research ? line(error instanceof Error ? error.message : "I didn't get that out.") : (error instanceof Error ? error.message : "I didn't get that out."), at: Date.now(), model: "desk", research },
      ]);
    } finally {
      setAsking(false);
      box.current?.focus();
    }
  }

  const bench: Array<[string, StudioDesk, string]> = [
    ["Scout", "floor", "Reads the book"],
    ["Trader", "trade", "Builds the order. You sign"],
    ["Risk", "harness", "Holds the cap"],
    ["Sentinel", "play", "Watches the sentence"],
    ["Chain", "chain", "Reads mainnet. Does not sign"],
  ];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#070a08] text-white lg:flex-row">
      <aside className={`${rail ? "absolute inset-y-0 left-0 z-30 flex" : "hidden"} w-[min(82%,280px)] flex-col border-r border-white/10 bg-[#090b09] shadow-2xl lg:static lg:flex lg:w-60 lg:shrink-0 lg:shadow-none`}>
        <div className="flex items-center justify-between px-3 pt-3">
          <p className="text-[13px] font-semibold">Agents</p>
          <button type="button" onClick={newThread} className="h-8 rounded-full bg-[#d6ff4a] px-3 text-[12px] font-semibold text-black">New</button>
        </div>
        <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
          {[{ id: "desk", name: "Desk" }, ...workers.map((row) => ({ id: row.id, name: row.name }))].map((agent) => (
            <li key={agent.id}>
              <button type="button" onClick={() => openAgent(agent.id)} className={`w-full rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold ${withAgent === agent.id ? "bg-white/10 text-white" : "text-white/70"}`}>
                {agent.name}
              </button>
              {withAgent === agent.id ? (
                <ul className="mt-0.5 space-y-0.5 pl-2">
                  {threads.map((row) => (
                    <li key={row.id}>
                      <button type="button" onClick={() => pickThread(row.id)} className={`w-full truncate rounded-lg px-2.5 py-1.5 text-left text-[12px] ${row.id === openId ? "bg-white text-black" : "text-white/50"}`}>
                        {row.title}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </aside>
      {rail ? <button type="button" aria-label="Close chats" className="absolute inset-0 z-20 bg-black/50 lg:hidden" onClick={() => setRail(false)} /> : null}
      {crew ? (
        <>
          <button type="button" aria-label="Close crew" className="absolute inset-0 z-20 bg-black/50" onClick={() => setCrew(false)} />
          <aside className="absolute inset-y-0 right-0 z-30 flex w-[min(86%,300px)] flex-col border-l border-white/10 bg-[#090b09] shadow-2xl">
            <div className="flex items-center justify-between px-3 pt-3">
              <p className="text-[13px] font-semibold">Crew</p>
              <button type="button" onClick={() => setCrew(false)} className="text-[12px] text-white/50">Close</button>
            </div>
            <p className="px-3 pt-3 text-[11px] tracking-[0.16em] text-white/40 uppercase">Subagents</p>
            <ul className="mt-1 space-y-0.5 overflow-y-auto px-2">
              {bench.map(([name, desk, line]) => (
                <li key={name}>
                  <button type="button" onClick={() => { setCrew(false); onOpenDesk(desk); }} className="w-full rounded-xl px-2.5 py-2 text-left">
                    <span className="block text-[13px] font-medium">{name}</span>
                    <span className="block text-[11px] text-white/35">{line}</span>
                  </button>
                </li>
              ))}
              {workers.map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => { setCrew(false); onOpenAgent(row.id); }} className="w-full rounded-xl px-2.5 py-2 text-left">
                    <span className="block text-[13px] font-medium">{row.name}</span>
                    <span className="block text-[11px] text-white/35">Yours</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="px-3 pt-4 text-[11px] tracking-[0.16em] text-white/40 uppercase">Ask in the chat</p>
            <p className="px-3 pb-4 text-[13px] leading-snug text-white/60">Say “make a sub-agent that…” and name the test. It is made here. It cannot sign.</p>
          </aside>
        </>
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-2 px-3 py-2">
          <button type="button" onClick={() => { setCrew(false); setRail((open) => !open); }} className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold ${rail ? "bg-white text-black" : "bg-white/10"}`}>Agents</button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold tracking-tight">Agents</p>
            <button type="button" onClick={() => setModels(true)} className="truncate text-[11px] font-semibold text-[#d6ff4a]">{modelLabel(lane)}</button>
          </div>
          <button type="button" onClick={() => { setRail(false); setCrew((open) => !open); }} className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold ${crew ? "bg-white text-black" : "bg-white/10"}`}>Crew</button>
          <button type="button" onClick={onTools} className="h-8 shrink-0 rounded-full bg-white/10 px-3 text-[12px] font-semibold text-white/80">Tools</button>
        </header>
        <ModelSheet open={models} onClose={() => setModels(false)} />
        <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-2">
          {bench.map(([name, desk, line]) => (
            <button key={name} type="button" onClick={() => onOpenDesk(desk)} className="shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left">
              <span className="block text-[13px] font-semibold">{name}</span>
              <span className="block max-w-40 truncate text-[11px] text-white/40">{line}</span>
            </button>
          ))}
          {workers.map((row) => (
            <button key={row.id} type="button" onClick={() => onOpenAgent(row.id)} className="shrink-0 rounded-2xl border border-white/10 px-3 py-2 text-left">
              <span className="block text-[13px] font-semibold">{row.name}</span>
              <span className="block text-[11px] text-white/40">Yours</span>
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <AgentTray beat={msgs.length} />
          <AgentComputer names={names} envelopeId={withAgent !== "desk" ? withAgent : null} />
          {msgs.length === 0 ? (
            <div className="mx-auto grid max-w-md gap-2 pb-4">
              <p className="text-sm text-white/55">Ask the desk. Nothing here signs for you.</p>
              {["What is cheap on the book?", "Which name is furthest from its mark?", "Read the risk before a size.", "Make a sub-agent that watches SOL."].map((idea) => (
                <button key={idea} type="button" onClick={() => void send(idea)} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3 text-left text-sm text-white/80">
                  {idea}
                </button>
              ))}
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
                  {!mine && msg.model ? <p className="ml-1 mt-0.5 text-[10px] text-white/35">{msg.model}</p> : null}
                  {!mine && msg.trace && msg.trace.length > 0 ? (
                    <button type="button" onClick={() => setOpenTrace(openTrace === msg.id ? null : msg.id)} className="mt-1 ml-1 text-left text-[11px] text-white/35">
                      {openTrace === msg.id ? msg.trace.map((step) => `${step.tool}: ${step.detail}`).join(" · ") : msg.trace.map((step) => step.tool).join(" · ")}
                    </button>
                  ) : null}
                  {!mine && msg.proposal ? (
                    <SignCard
                      msgId={msg.id}
                      proposal={msg.proposal}
                      busy={busy}
                      shown={sizes[msg.id] ?? String(msg.proposal.usd)}
                      onShown={(value) => setSizes((cur) => ({ ...cur, [msg.id]: value }))}
                      onSign={onSign}
                    />
                  ) : null}
                  {!mine && msg.research?.strategy ? (
                    <StrategyCard
                      strategy={msg.research.strategy}
                      busy={busy}
                      onChange={(next) => {
                        saveResearch(next);
                        setMsgs((rows) => rows.map((item) => (item.id === msg.id && item.research ? { ...item, research: { ...item.research, strategy: next } } : item)));
                      }}
                      onTrade={(row) => onSign(row)}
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
            <div ref={end} />
          </div>
        </div>
        <div className="shrink-0 border-t border-white/10 bg-[#070a08]">
          <div className="flex items-center gap-2 px-3 pt-2">
            <button
              type="button"
              onClick={() => {
                const next = mode === "research" ? "desk" : "research";
                setMode(next);
                window.sessionStorage.setItem("senda.agent.mode", next);
              }}
              className={`h-8 rounded-full px-3 text-xs font-semibold ${mode === "research" ? "bg-[#d6ff3a] text-black" : "border border-white/15 text-white/70"}`}
            >
              Research
            </button>
            <button
              type="button"
              onClick={() => {
                const next = writeDaemon({ ...readDaemon(), on: !auto, lastAt: Date.now() });
                setAuto(next.on);
                toast.success(next.on ? "Auto research is on. Ideas land in Desk while this page is open." : "Auto research is off.");
              }}
              className={`h-8 rounded-full px-3 text-xs font-semibold ${auto ? "bg-white text-black" : "border border-white/15 text-white/70"}`}
            >
              Auto
            </button>
            <p className="min-w-0 truncate text-[11px] text-white/40">
              {mode === "research" ? "Type 1 for 1% risk. You do not have to say the name." : auto ? "Auto research posts a new idea on Desk." : "Ask here. You still sign."}
            </p>
          </div>
          <form
            className="flex items-end gap-2 px-2 py-2"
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
                  if (!file || file.size > 1_500_000) return;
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
              placeholder="Message"
              className="glass-dark max-h-28 min-h-11 flex-1 resize-none rounded-full px-4 py-2.5 text-[16px] outline-none placeholder:text-[#6f947c]"
            />
            {shot ? <img src={shot} alt="" className="mb-1 h-9 w-9 rounded-lg object-cover" /> : null}
            <button type="submit" disabled={!draft.trim() || asking} aria-label="Send" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#c6f56a] text-lg font-semibold text-[#10210c] disabled:opacity-40">↑</button>
          </form>
        </div>
      </div>
      <aside className="hidden w-72 shrink-0 flex-col gap-2 overflow-y-auto border-l border-white/10 p-3 xl:flex">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Boxes</p>
        {bench.map(([name, desk, line]) => (
          <button key={name} type="button" onClick={() => onOpenDesk(desk)} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-3 text-left">
            <span className="block text-sm font-semibold">{name}</span>
            <span className="mt-1 block text-[12px] leading-snug text-white/45">{line}</span>
          </button>
        ))}
        {workers.map((row) => (
          <button key={row.id} type="button" onClick={() => onOpenAgent(row.id)} className="rounded-2xl border border-white/10 px-3 py-3 text-left">
            <span className="block text-sm font-semibold">{row.name}</span>
            <span className="mt-1 block text-[12px] text-white/45">Your agent</span>
          </button>
        ))}
      </aside>
    </div>
  );
}

function SignCard({
  proposal,
  busy,
  shown,
  onShown,
  onSign,
}: {
  msgId: string;
  proposal: Proposal;
  busy: boolean;
  shown: string;
  onShown: (value: string) => void;
  onSign: (row: Proposal) => void;
}) {
  const usd = Number(shown);
  return (
    <div className="mt-2 ml-1 max-w-[80%] rounded-2xl border border-white/10 px-3 py-2">
      <p className="text-[12px] text-white/50">{proposal.why}</p>
      <div className="mt-2 flex items-center gap-2">
        <input value={shown} onChange={(event) => onShown(event.target.value)} inputMode="decimal" className="h-9 w-24 rounded-full bg-white/10 px-3 font-mono text-sm outline-none" />
        <button
          type="button"
          disabled={busy || !(usd > 0)}
          onClick={() => onSign({ ...proposal, usd })}
          className="h-9 rounded-full bg-[#d6ff4a] px-3 text-sm font-semibold text-black disabled:opacity-40"
        >
          Sign
        </button>
      </div>
    </div>
  );
}

function StrategyCard({
  strategy,
  busy,
  onChange,
  onTrade,
}: {
  strategy: ResearchStrategy;
  busy: boolean;
  onChange: (next: ResearchStrategy) => void;
  onTrade: (row: Proposal) => void;
}) {
  const sim = strategy.sim;
  const blocked = sim ? sim.tradable === false : false;
  return (
    <div className="mt-2 ml-1 max-w-[80%] rounded-2xl border border-white/10 px-3 py-2 text-left">
      <p className="text-sm font-semibold">{strategy.name}</p>
      <p className="mt-1 text-[12px] leading-snug text-white/55">{strategy.thesis}</p>
      <p className="mt-1 text-[12px] leading-snug text-white/70">{strategy.rule}</p>
      {sim ? (
        <p className="mt-2 font-mono text-[11px] text-white/45">
          {sim.trades} trades · {(sim.winRate * 100).toFixed(0)}% · {sim.expectancyR.toFixed(2)}R · {sim.span}
          {blocked ? " · not deployable" : ""}
        </p>
      ) : null}
      <button
        type="button"
        disabled={busy || blocked}
        onClick={() => onTrade({ symbol: strategy.symbol, side: strategy.side, usd: strategy.usd, why: strategy.thesis, mint: strategy.mint })}
        className="mt-2 h-9 rounded-full bg-[#d6ff4a] px-3 text-sm font-semibold text-black disabled:opacity-40"
      >
        {blocked ? "Not a trade" : "Trade"}
      </button>
      <button type="button" className="ml-2 text-[11px] text-white/35" onClick={() => onChange({ ...strategy, status: strategy.status === "deployed" ? "draft" : "deployed" })}>
        {strategy.status}
      </button>
    </div>
  );
}
