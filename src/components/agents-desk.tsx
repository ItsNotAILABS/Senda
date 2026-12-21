import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Binoculars, CalendarClock, Eye, FileText, Lock, Shield, TrendingDown, TrendingUp } from "lucide-react";
import { AgentComputer } from "@/components/agent-computer";
import { BundleDesk } from "@/components/bundle-desk";
import { MoneyBar } from "@/components/money-bar";
import { TabLead } from "@/components/tab-lead";
import { bookLevel, pushLevel, review, type Gate } from "@/lib/agent-risk";
import { gateRisk } from "@/lib/desk-rules";
import { recall, remember } from "@/lib/agent-memory";
import { JOBS, think, type Job, type Queue } from "@/lib/agent-shift";
import { ACTIONS, ORDER_TYPES, STRATEGIES, type AgentAction, type OrderType } from "@/lib/agent-book";
import { createEnvelope, dropEnvelope, listEnvelopes, patchEnvelope, writeLog, type Envelope } from "@/lib/agent-envelope";
import { loadJobs, saveJobs, todayKey, type AgentJobs } from "@/lib/agents";
import { spendCap } from "@/lib/spend-cap";
import { quoteRoute, signRoute, SOL } from "@/lib/jup-sign";
import { USDC } from "@/lib/jup-exec";
import { payUsdc } from "@/lib/solana-pay";
import { connectPhantom, mintDecimals, readChain } from "@/lib/phantom";
import { assertAgentBox } from "@/lib/agent-box";
import { guardRoute } from "@/lib/route-guard";
import { parseIntent } from "@/lib/intent";
import { VAULT_RECEIPTS } from "@/lib/vault-book";
import { runPrestock } from "@/lib/prestock";
import { jupTape, type TapeRow } from "@/lib/world-book";
import { listVows } from "@/lib/conviction";
import { loadAlerts } from "@/lib/price-alerts";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { readUsing } from "@/lib/using";
import { cn } from "@/lib/utils";

let signing = false;

type Id = "cheap" | "rich" | "daily";

const JOB_ICON = {
  scout: Binoculars,
  discount: TrendingDown,
  rich: TrendingUp,
  daily: CalendarClock,
  cover: Shield,
  clerk: FileText,
} as const satisfies Record<Job, unknown>;

const BUILT_ICON = {
  cheap: TrendingDown,
  rich: TrendingUp,
  daily: CalendarClock,
} as const satisfies Record<Id, unknown>;

const SHEET = "senda.sheet.v1";

const READY = [
  {
    id: "drop",
    title: "Watch a drop",
    job: "cover",
    side: "buy",
    holdCap: false,
    icon: Eye,
    line: "Flags a hard drop on the live name. It does not buy.",
    mandate: "Watch the live name. Flag a hard drop. Do not send.",
  },
  {
    id: "cheap",
    title: "Buy the cheap print",
    job: "discount",
    side: "buy",
    holdCap: false,
    icon: TrendingDown,
    line: "Queues a buy when a print is under its mark.",
    mandate: "Queue a buy when a print is cheap versus its mark. The user signs.",
  },
  {
    id: "cap",
    title: "Hold the cap",
    job: "scout",
    side: "buy",
    holdCap: true,
    icon: Lock,
    line: "Keeps every queued size at or under the spend cap.",
    mandate: "Hold the spend cap. Write the tape. Do not queue a send above the cap.",
  },
  {
    id: "book",
    title: "Log the book",
    job: "clerk",
    side: "buy",
    holdCap: false,
    icon: FileText,
    line: "Writes the book onto the sheet. No money moves.",
    mandate: "Log the book onto the sheet. Do not send.",
  },
] as const;

function readSheet(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const cur = JSON.parse(window.localStorage.getItem(SHEET) || "{}") as Record<string, string>;
    return cur && typeof cur === "object" && !Array.isArray(cur) ? cur : {};
  } catch {
    return {};
  }
}

function heldCap(): number | null {
  const on = listEnvelopes().some((e) => e.name === "Hold the cap" && e.job === "scout" && e.armed !== false);
  return on ? spendCap() : null;
}

function boundQueue<T extends Queue | null>(queue: T): T {
  if (!queue) return queue;
  const cap = heldCap();
  if (cap == null || queue.usd <= cap) return queue;
  return { ...queue, usd: cap };
}

const field = "min-h-11 w-full rounded-2xl border border-white/[0.08] bg-black/30 px-3 text-sm outline-none placeholder:text-subtle";

export function AgentsDesk({ names }: { names: HouseListing[] }) {
  const book = useMemo(
    () => names.filter((n) => n.venue === "prestocks" && n.last > 0 && n.mark > 0),
    [names],
  );
  const [tape, setTape] = useState<TapeRow[]>([]);
  const cheap = [...book].sort((a, b) => (a.premium ?? 0) - (b.premium ?? 0))[0];
  const rich = [...book].sort((a, b) => (b.premium ?? 0) - (a.premium ?? 0))[0];
  const [id, setId] = useState<Id>("cheap");
  const [jobs, setJobs] = useState<AgentJobs>(() => loadJobs());
  const [envs, setEnvs] = useState<Envelope[]>(() => listEnvelopes());
  const [made, setMade] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftSay, setDraftSay] = useState("");
  const [said, setSaid] = useState("");
  const [thread, setThread] = useState<{ who: "you" | "desk"; text: string }[]>([]);
  const [draftJob, setDraftJob] = useState<Job>("scout");
  const [draftSide, setDraftSide] = useState<"buy" | "sell">("buy");
  const [bring, setBring] = useState("");
  const [usd, setUsd] = useState(25);
  const [symbol, setSymbol] = useState(book[0]?.symbol ?? "");
  const [payWith, setPayWith] = useState<"USDC" | "SOL">("USDC");
  const [draftOrder, setDraftOrder] = useState<OrderType>("market");
  const [draftAction, setDraftAction] = useState<AgentAction>("swap");
  const [draftPx, setDraftPx] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const [watch, setWatch] = useState<string[]>(() => {
    const u = readUsing();
    return u ? [u.symbol] : [];
  });
  const [busy, setBusy] = useState(false);
  const [series, setSeries] = useState<number[]>([]);
  const [sheet, setSheet] = useState<Record<string, string>>(() => readSheet());
  const wallet = useWallet();
  const runRef = useRef<(row?: Envelope) => Promise<void>>(async () => undefined);
  const picked = book.find((n) => n.symbol === symbol) ?? book[0];

  function watched(env: Envelope): HouseListing[] {
    const symbols = new Set(env.symbols.map((s) => s.toUpperCase()));
    const base = symbols.size
      ? names.filter((n) => n.last > 0 && n.mint && symbols.has(n.symbol.toUpperCase()))
      : book;
    if (!symbols.size) return base;
    const have = new Set(base.map((n) => n.symbol.toUpperCase()));
    const extra: HouseListing[] = [];
    for (const row of tape) {
      if (!symbols.has(row.symbol.toUpperCase()) || have.has(row.symbol.toUpperCase())) continue;
      if (!(row.price && row.price > 0) || row.id.length < 32) continue;
      extra.push({
        id: row.id,
        venue: "tessera",
        mint: row.id,
        symbol: row.symbol,
        name: row.name,
        question: "",
        description: "",
        last: row.price,
        mark: row.price,
        premium: 0,
        valuation: 0,
        holders: 0,
        liquidity: 0,
        change24h: row.change,
        url: "",
        swapUrl: "",
        sector: "coin",
        image: row.icon ?? "",
      });
    }
    return [...base, ...extra];
  }

  function put(next: AgentJobs) {
    setJobs(saveJobs(next));
  }

  useEffect(() => {
    jupTape()
      .then(setTape)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const level = bookLevel(book.map((n) => n.last));
    if (level > 0) setSeries(pushLevel(level));
  }, [book]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      let changed = false;
      for (const e of listEnvelopes()) {
        const out = think(e, watched(e));
        if (!out) continue;
        changed = true;
        const raw = out.queue ?? e.queue;
        const queue = boundQueue(raw);
        writeLog(e.id, out.log);
        if (raw && queue && queue.usd < raw.usd) writeLog(e.id, `Held ${raw.symbol} at the cap. $${raw.usd} is now $${queue.usd}.`);
        patchEnvelope(e.id, { lastTick: new Date().toISOString(), queue });
      }
      if (changed) {
        setEnvs(listEnvelopes());
        setSheet(readSheet());
      }
      const due = listEnvelopes().find(
        (e) => e.armed !== false && e.queue && e.queue.action !== "watch" && e.queue.action !== "lend" && e.action !== "watch" && e.action !== "lend",
      );
      if (due) void runRef.current(due);
    }, 20_000);
    return () => window.clearInterval(timer);
  }, [book, names, tape]);

  const focus = id === "rich" ? rich : id === "daily" ? picked : cheap;
  const side = id === "rich" ? "sell" : "buy";
  const gate: Gate | null = focus
    ? review({
        symbol: focus.symbol,
        side,
        usd,
        premium: focus.premium,
        change24h: focus.change24h,
        series,
        cap: spendCap(),
      })
    : null;
  const sendUsd = gate?.usd ?? usd;
  const hits = focus
    ? recall({
        premium: focus.premium ?? 0,
        change24h: focus.change24h ?? 0,
        drawdown: gate?.drawdown ?? 0,
        side,
      })
    : [];
  const prior = hits.find((h) => h.score > 0.85);

  function note(symbol: string, side: "buy" | "sell", amount: number, name?: HouseListing) {
    remember({
      at: new Date().toISOString(),
      symbol,
      side,
      usd: amount,
      premium: name?.premium ?? 0,
      change24h: name?.change24h ?? 0,
      drawdown: gate?.drawdown ?? 0,
    });
  }

  async function owner(): Promise<string> {
    const existing = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
    const who = existing || (await connectPhantom());
    if (!existing) {
      const linked = wallet.linkChain(who, "Phantom", "phantom");
      if (!linked.ok) throw new Error(linked.error || "Could not keep the address.");
    }
    return who;
  }

  async function run() {
    setBusy(true);
    try {
      const who = await owner();
      if (gate?.blocked) throw new Error(gate.blocked);
      const usd = sendUsd;
      if (!(usd > 0)) throw new Error("The risk gate cut this to nothing.");
      const buyMint = id === "cheap" ? cheap?.mint : picked?.mint;
      const buySymbol = id === "cheap" ? cheap?.symbol : picked?.symbol;
      if (id !== "rich" && payWith === "SOL") {
        if (id === "daily" && picked && jobs.daily?.mint === picked.mint && jobs.daily.lastDay === todayKey()) {
          throw new Error(`Today's buy of ${picked.symbol} already went out.`);
        }
        if (!buyMint || !buySymbol) throw new Error("No name to buy.");
        assertAgentBox({ usd, mint: buyMint, allowed: book.map((n) => n.mint) });
        const px = await quoteRoute({ inputMint: SOL, outputMint: USDC, amountRaw: 1e9, outDecimals: 6 });
        if (!(px.outUi > 0)) throw new Error("No SOL price.");
        const solAmt = usd / px.outUi;
        const dOut = await mintDecimals(buyMint);
        const depth = await quoteRoute({ inputMint: SOL, outputMint: buyMint, amountRaw: Math.floor(solAmt * 1e9), outDecimals: dOut });
        if (depth.impact > 5) throw new Error(`Price impact is ${depth.impact.toFixed(1)}%. Nothing was sent.`);
        const done = await signRoute({
          owner: who,
          inputMint: SOL,
          outputMint: buyMint,
          amountRaw: Math.floor(solAmt * 1e9),
          outDecimals: dOut,
          usd,
          agent: true,
        });
        if (id === "daily" && picked) put({ ...jobs, daily: { symbol: picked.symbol, mint: picked.mint, usd, lastDay: todayKey() } });
        if (id === "cheap" && cheap) put({ ...jobs, cheap: { usd, under: cheap.premium ?? 0 } });
        toast.success(`Bought ${buySymbol} with SOL. ${done.signature.slice(0, 8)}…`);
        note(buySymbol, "buy", usd, id === "cheap" ? cheap : picked);
        return;
      }
      if (id === "cheap") {
        if (!cheap) throw new Error("No names on the book.");
        assertAgentBox({ usd, mint: cheap.mint, allowed: book.map((n) => n.mint) });
        const preview = await guardRoute({ mint: cheap.mint, side: "buy", usd, price: cheap.last, symbol: cheap.symbol });
        const done = await runPrestock({ owner: who, mint: cheap.mint, side: "buy", usd, price: cheap.last });
        put({ ...jobs, cheap: { usd, under: cheap.premium ?? 0 } });
        toast.success(`${preview.line}. ${done.signature.slice(0, 8)}…`);
        note(cheap.symbol, "buy", usd, cheap);
      } else if (id === "rich") {
        const snap = await readChain(who);
        const held = book.find((n) => (snap.tokens.find((t) => t.mint === n.mint)?.ui ?? 0) > 0 && (n.premium ?? 0) > 0);
        const target = held ?? null;
        if (!target) throw new Error("Nothing you hold is above its mark.");
        assertAgentBox({ usd, mint: target.mint, allowed: book.map((n) => n.mint) });
        const preview = await guardRoute({ mint: target.mint, side: "sell", usd, price: target.last, symbol: target.symbol });
        const done = await runPrestock({ owner: who, mint: target.mint, side: "sell", usd, price: target.last });
        put({ ...jobs, rich: { usd } });
        toast.success(`${preview.line}. ${done.signature.slice(0, 8)}…`);
        note(target.symbol, "sell", usd, target);
      } else {
        if (!picked) throw new Error("Pick a name.");
        if (jobs.daily?.mint === picked.mint && jobs.daily.lastDay === todayKey()) {
          throw new Error(`Today's buy of ${picked.symbol} already went out.`);
        }
        assertAgentBox({ usd, mint: picked.mint, allowed: book.map((n) => n.mint) });
        const preview = await guardRoute({ mint: picked.mint, side: "buy", usd, price: picked.last, symbol: picked.symbol });
        const done = await runPrestock({ owner: who, mint: picked.mint, side: "buy", usd, price: picked.last });
        put({ ...jobs, daily: { symbol: picked.symbol, mint: picked.mint, usd, lastDay: todayKey() } });
        toast.success(`${preview.line}. ${done.signature.slice(0, 8)}…`);
        note(picked.symbol, "buy", usd, picked);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "It did not send.");
    } finally {
      setBusy(false);
    }
  }

  const env = envs.find((e) => e.id === made) ?? null;

  async function runMade(target?: Envelope) {
    const row = target ?? env;
    if (!row || signing) return;
    signing = true;
    setMade(row.id);
    setBusy(true);
    try {
      const who = await owner();
      const action = row.queue?.action || row.action || "swap";
      const order = row.queue?.order || row.order || "market";
      const px = row.queue?.limitPx || row.limitPx || 0;
      const side = row.queue?.side ?? row.side;
      if (action === "watch") throw new Error("This contract only watches.");
      if (action === "lend") throw new Error("Open xStocks and sign the deposit on the Kamino market. This desk does not deposit.");
      if (action === "pay") {
        const to = (row.queue?.payTo || row.payTo || "").trim();
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to)) throw new Error("The contract has no Solana address.");
        const usd = Math.min(row.queue?.usd ?? row.maxUsd, row.maxUsd, spendCap());
        if (!(usd > 0)) throw new Error("The cap is zero.");
        const done = await payUsdc({ owner: who, to, usd, memo: row.name });
        writeLog(row.id, `Paid $${usd} USDC · ${done.signature.slice(0, 8)}`);
        patchEnvelope(row.id, { queue: null, spentUsd: Math.round(((row.spentUsd ?? 0) + usd) * 100) / 100, signedOn: row.job === "daily" ? new Date().toISOString().slice(0, 10) : row.signedOn });
        setEnvs(listEnvelopes());
        toast.success(`${row.name} paid $${usd}. ${done.signature.slice(0, 8)}…`);
        return;
      }
      const scope = watched(row);
      const queued = row.queue ? scope.find((n) => n.symbol === row.queue?.symbol) : null;
      const pool = row.symbols.length ? scope.filter((n) => row.symbols.includes(n.symbol)) : scope;
      const pick =
        queued ??
        [...pool].sort((a, b) => (row.side === "sell" ? (b.premium ?? 0) - (a.premium ?? 0) : (a.premium ?? 0) - (b.premium ?? 0)))[0];
      if (!pick) throw new Error("No name inside this envelope.");
      const g = await gateRisk({
        data: {
          side,
          usd: Math.min(row.queue?.usd ?? row.maxUsd, spendCap()),
          cap: Math.min(row.maxUsd, spendCap()),
          series,
        },
      });
      if (!g.ok) throw new Error(g.error);
      if (g.blocked) throw new Error(g.blocked);
      if (!pick) throw new Error("No name inside this envelope.");
      if (order === "limit" && px > 0) {
        const ok = side === "buy" ? pick.last <= px : pick.last >= px;
        if (!ok) throw new Error(`${pick.symbol} is ${pick.last}. The limit is ${px}.`);
      }
      if (order === "stop" && px > 0) {
        const ok = side === "sell" ? pick.last <= px : pick.last >= px;
        if (!ok) throw new Error(`${pick.symbol} has not traded through ${px}.`);
      }
      assertAgentBox({ usd: g.usd, mint: pick.mint, allowed: pool.map((n) => n.mint), cap: Math.min(row.maxUsd, spendCap()) });
      const preview = await guardRoute({ mint: pick.mint, side, usd: g.usd, price: pick.last, symbol: pick.symbol, maxImpact: row.maxImpact });
      const done = await runPrestock({ owner: who, mint: pick.mint, side, usd: g.usd, price: pick.last });
      const line = `${side} ${pick.symbol} $${g.usd} · ${done.signature.slice(0, 8)}`;
      writeLog(row.id, line);
      patchEnvelope(row.id, {
        queue: null,
        spentUsd: Math.round(((row.spentUsd ?? 0) + g.usd) * 100) / 100,
        signedOn: row.job === "daily" ? new Date().toISOString().slice(0, 10) : row.signedOn,
      });
      setEnvs(listEnvelopes());
      note(pick.symbol, side, g.usd, pick);
      toast.success(`${preview.line}. ${done.signature.slice(0, 8)}…`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "It did not send.";
      writeLog(row.id, msg);
      setEnvs(listEnvelopes());
      toast.error(msg);
    } finally {
      signing = false;
      setBusy(false);
    }
  }

  runRef.current = runMade;

  function toolReply(text: string): string | null {
    const t = text.toLowerCase();
    if (/\balert\b/.test(t)) {
      const n = loadAlerts().length;
      return n ? `${n} alerts on this phone. A price, a percent, or a quantity. They fire while that tab is open.` : "No alert is armed. Set a price, a percent, or a quantity on the ticket.";
    }
    if (t.includes("vault") || t.includes("park")) return "The vault is a second address. A swap from that address is refused. Park sends USDC or SOL there. You sign.";
    if (t.includes("peso") || t.includes("mexico") || t.includes("bitso")) return "USDC to the Solana address Bitso shows is quoted in pesos. SPEI stays in Bitso. I do not send it.";
    if (t.includes("rent") || t.includes("empty account")) return "Empty token accounts are on the wallet card. Close empty returns that SOL to this wallet. You sign. An account that still holds tokens stays.";
    if (t.includes("nigeria") || t.includes("naira")) return "Nigeria cash-out is on the house book. You sign USDC. The Nigeria book posts the naira. It does not call NIP.";
    return null;
  }

  function sayTrade() {
    const text = said.trim();
    if (!text) return;
    setThread((cur) => [...cur, { who: "you", text }].slice(-40));
    const bookPlus = [
      ...VAULT_RECEIPTS.map((r) => ({ symbol: r.symbol, name: r.name, mint: r.mint })),
      ...book.map((n) => ({ symbol: n.symbol, name: n.name, mint: n.mint })),
    ];
    const parsed = parseIntent(text, bookPlus);
    const tool = toolReply(text);
    if (!parsed.ok) {
      setThread((cur) => [...cur, { who: "desk", text: tool || parsed.error }].slice(-40));
      setSaid("");
      if (!tool) toast.error(parsed.error);
      return;
    }
    const onHouse = book.some((n) => n.symbol === parsed.symbol);
    const answer = parsed.refused ? `${parsed.line} ${parsed.refused}` : `${parsed.line} Confirm it in Phantom.`;
    setThread((cur) => [...cur, { who: "desk", text: answer }].slice(-40));
    if (parsed.kind === "send" || !onHouse) {
      void speak(parsed);
      return;
    }
    const row = createEnvelope({
      name: `${parsed.side} ${parsed.symbol}`.slice(0, 40),
      mandate: text,
      symbols: [parsed.symbol],
      maxUsd: parsed.usd,
      side: parsed.side,
      job: "scout",
      action: "swap",
      order: "market",
      maxImpact: parsed.maxImpact ?? undefined,
    });
    patchEnvelope(row.id, {
      queue: { symbol: parsed.symbol, side: parsed.side, usd: parsed.usd, why: parsed.line, action: "swap", order: "market" },
    });
    const next = listEnvelopes();
    setEnvs(next);
    setMade(row.id);
    setSaid("");
    toast.success(answer);
    void runRef.current(next.find((e) => e.id === row.id));
  }

  async function speak(parsed: Extract<ReturnType<typeof parseIntent>, { ok: true }>) {
    setBusy(true);
    try {
      const existing = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
      const owner = existing || (await connectPhantom());
      if (!existing) {
        const linked = wallet.linkChain(owner, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "Could not keep the address.");
      }
      if (parsed.kind === "send") {
        assertAgentBox({ usd: parsed.usd, mint: USDC, allowed: [], cap: parsed.usd, velocity: true });
        const done = await payUsdc({ owner, to: parsed.to, usd: parsed.usd, memo: "senda" });
        toast.success(`Sent $${parsed.usd.toFixed(2)} USDC. ${done.signature.slice(0, 8)}…`);
      } else {
        if (parsed.mint.length < 32) throw new Error("That name has no mint on this book.");
        assertAgentBox({ usd: parsed.usd, mint: parsed.mint, allowed: [parsed.mint], cap: parsed.usd, velocity: true });
        const done = await runPrestock({ owner, mint: parsed.mint, side: parsed.side, usd: parsed.usd, price: 0 });
        toast.success(`${parsed.line} ${done.signature.slice(0, 8)}…`);
      }
      setSaid("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "It did not send.");
    } finally {
      setBusy(false);
    }
  }

  function makeAgent() {
    const row = createEnvelope({
      name: draftName,
      mandate: draftSay,
      symbols: watch,
      maxUsd: usd,
      side: draftSide,
      job: draftJob,
      action: draftAction,
      order: draftOrder,
      limitPx: Number(draftPx) || 0,
      payTo: draftTo.trim(),
    });
    setEnvs(listEnvelopes());
    setMade(row.id);
    setDraftName("");
    setDraftSay("");
    toast.success(`${row.name} is on the roster. Nothing sends until you sign.`);
  }

  function armStrategy(s: (typeof STRATEGIES)[number]) {
    const px = Number(draftPx) || 0;
    if ((s.order === "limit" || s.order === "stop") && !(px > 0)) {
      toast.error("Set a price first. It sits on the contract.");
      return;
    }
    if (s.action === "pay" && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(draftTo.trim())) {
      toast.error("Put the Solana address on the contract first.");
      return;
    }
    const fields = {
      mandate: s.mandate,
      symbols: s.symbols.length ? s.symbols : watch,
      maxUsd: Math.max(1, Math.round(usd)),
      side: s.side,
      job: s.job,
      action: s.action,
      order: s.order,
      limitPx: px,
      payTo: draftTo.trim(),
      strategy: s.id,
      armed: true,
      lastTick: "",
    };
    const existing = listEnvelopes().find((e) => e.strategy === s.id);
    const row = existing ? patchEnvelope(existing.id, fields) : createEnvelope({ name: s.title, ...fields });
    if (!row) return;
    const out = think({ ...row, lastTick: "" }, book);
    if (out) {
      writeLog(row.id, out.log);
      patchEnvelope(row.id, { lastTick: new Date().toISOString(), queue: out.queue ? boundQueue(out.queue) : null });
    }
    setEnvs(listEnvelopes());
    setMade(row.id);
    toast.success(`${s.title} is armed. Nothing sends until you sign.`);
  }

  function bringOne() {
    let raw: unknown;
    try {
      raw = JSON.parse(bring);
    } catch {
      toast.error("That is not JSON.");
      return;
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      toast.error("That is not JSON.");
      return;
    }
    const body = raw as Record<string, unknown>;
    const job = JOBS.find((j) => j.id === body.job)?.id;
    if (!job) {
      toast.error("That job is not one of the desk jobs.");
      return;
    }
    if (body.side !== "buy" && body.side !== "sell") {
      toast.error("Side has to be buy or sell.");
      return;
    }
    const maxUsd = typeof body.maxUsd === "number" ? body.maxUsd : Number(body.maxUsd);
    if (!Number.isFinite(maxUsd)) {
      toast.error("maxUsd has to be a number.");
      return;
    }
    const symbols = Array.isArray(body.symbols) ? body.symbols.filter((s): s is string => typeof s === "string") : [];
    const row = createEnvelope({
      name: typeof body.name === "string" ? body.name : "",
      mandate: typeof body.mandate === "string" ? body.mandate : "",
      symbols,
      maxUsd,
      side: body.side,
      job,
    });
    setEnvs(listEnvelopes());
    setMade(row.id);
    setBring("");
    toast.success(`${row.name} is on the roster. Nothing sends until you sign.`);
  }

  function lookNow() {
    for (const e of listEnvelopes()) {
      if (e.armed === false) continue;
      patchEnvelope(e.id, { lastTick: "" });
      const fresh = listEnvelopes().find((x) => x.id === e.id);
      if (!fresh) continue;
      const out = think(fresh, book);
      if (!out) continue;
      const queue = out.queue ? boundQueue(out.queue) : null;
      if (out.queue && queue && queue.usd < out.queue.usd) {
        writeLog(e.id, `${out.log} Held ${out.queue.symbol} at the cap. $${out.queue.usd} is now $${queue.usd}.`);
      } else writeLog(e.id, out.log);
      patchEnvelope(e.id, { lastTick: new Date().toISOString(), queue });
    }
    setEnvs(listEnvelopes());
    setSheet(readSheet());
  }

  function armReady(desk: (typeof READY)[number]) {
    const cap = spendCap();
    const live = book.find((n) => n.symbol === readUsing()?.symbol) ?? book[0];
    const symbols = desk.id === "drop" && live ? [live.symbol] : [];
    const maxUsd = desk.holdCap ? cap : Math.min(cap, Math.max(1, Math.round(usd)));
    const mandate = desk.id === "drop" && live ? `Watch ${live.symbol}. Flag a hard drop. Do not send.` : desk.mandate;
    const existing = listEnvelopes().find((e) => e.name === desk.title && e.job === desk.job);
    const row = existing
      ? patchEnvelope(existing.id, { armed: true, mandate, symbols, maxUsd, side: desk.side, lastTick: "" })
      : createEnvelope({
          name: desk.title,
          mandate,
          symbols,
          maxUsd,
          side: desk.side,
          job: desk.job,
        });
    if (!row) return;
    const out = think(row, book);
    if (out) {
      const queue = out.queue ? boundQueue({ ...out.queue, usd: Math.min(out.queue.usd, cap, maxUsd) }) : null;
      writeLog(row.id, out.log);
      patchEnvelope(row.id, { lastTick: new Date().toISOString(), queue });
    }
    if (desk.holdCap) {
      for (const e of listEnvelopes()) {
        if (!e.queue || e.queue.usd <= cap) continue;
        writeLog(e.id, `Held ${e.queue.symbol} at the cap. $${e.queue.usd} is now $${cap}.`);
        patchEnvelope(e.id, { queue: { ...e.queue, usd: cap } });
      }
      writeLog(row.id, `Cap held at $${cap}. Nothing moves until you sign.`);
    }
    setSheet(readSheet());
    setEnvs(listEnvelopes());
    setMade(row.id);
    const queued = listEnvelopes().find((e) => e.id === row.id)?.queue;
    toast.success(
      queued
        ? `${desk.title} queued ${queued.side} ${queued.symbol} for $${queued.usd}. Sign it in the queue.`
        : `${desk.title} is armed. Nothing sends until you sign.`,
    );
  }

  const rows: { id: Id; title: string; line: string }[] = [
    {
      id: "cheap",
      title: "Buy what's cheap",
      line: cheap ? `${cheap.symbol} is ${formatPremium(cheap.premium)} versus its mark.` : "Waiting on the book.",
    },
    {
      id: "rich",
      title: "Sell what got rich",
      line: rich && (rich.premium ?? 0) > 0 ? `${rich.symbol} is ${formatPremium(rich.premium)} over its mark.` : "Nothing on the book is over its mark.",
    },
    {
      id: "daily",
      title: "Buy one every day",
      line: jobs.daily ? `${jobs.daily.symbol} · $${jobs.daily.usd} · last ${jobs.daily.lastDay || "never"}` : "Pick a name. One buy a day.",
    },
  ];

  const capNow = spendCap();
  const ask = env?.queue ? Math.min(env.queue.usd, capNow) : env ? Math.min(env.maxUsd, capNow) : sendUsd;
  const barPct = Math.max(0, Math.min(100, (ask / Math.max(capNow, 1)) * 100));
  const ordered = [...envs].sort((a, b) => Number(Boolean(b.queue)) - Number(Boolean(a.queue)));
  const waiting = ordered.filter((e) => e.queue).length;
  const move = rows.find((r) => r.id === id);

  return (
    <div className="space-y-3 px-3 py-3 lg:px-4">
      <TabLead
        kicker="Agents"
        title="An agent that watches the book"
        accent="You still sign."
        line="An armed contract queues the names on it and asks Phantom to sign, until the dollars on that contract are used. Only the daily desk stops after one fill. The server still has no key."
        live={["Create an envelope", "Arm a ready desk", "The computer log", "You sign the queue"]}
        coming={["An agent you host off this browser", "A key of its own"]}
      />
      <MoneyBar />
      <Link to="/ideas" className="glass flex items-center justify-between rounded-[22px] px-4 py-3">
        <span>
          <span className="block text-sm font-semibold">Ideas on this phone</span>
          <span className="mt-0.5 block text-xs text-white/50">{listVows().length ? `${listVows().length} stamped. The agent reads the same list. It does not sign them.` : "Nothing stamped yet. The mark is made on the idea desk."}</span>
        </span>
        <span className="text-sm text-white/60">Open</span>
      </Link>
      <Link to="/payments/mexico" className="glass flex items-center justify-between rounded-[22px] px-4 py-3">
        <span>
          <span className="block text-sm font-semibold">Peso book and alerts</span>
          <span className="mt-0.5 block text-xs text-white/50">{loadAlerts().length ? `${loadAlerts().length} armed. Same list as the ticket. The agent does not send the peso.` : "No alert armed. A percent, a price, or a quantity. The card form is the publishable key. The agent cannot charge it."}</span>
        </span>
        <span className="text-sm text-white/60">Open</span>
      </Link>
      <BundleDesk mode="sign" />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sayTrade();
        }}
        className="overflow-hidden rounded-[28px] border border-[#1a3d2a] bg-[#07140e]"
      >
        <div className="flex items-center justify-between px-4 pt-4">
          <p className="text-sm font-semibold text-[#d7f5c4]">Desk</p>
          <p className="text-[11px] text-[#8fb89a]">You sign</p>
        </div>
        <div className="mt-3 flex max-h-80 flex-col gap-2 overflow-y-auto px-3 pb-2">
          {thread.length === 0 ? (
            <p className="rounded-2xl bg-[#0e2418] px-3 py-2 text-sm leading-relaxed text-[#d7f5c4]">
              Say a size and a name on this book. I can also read the alerts, the vault, the peso desk, and the empty accounts. I do not sign.
            </p>
          ) : null}
          {thread.map((line, i) => (
            <p
              key={`${i}-${line.who}`}
              className={cn(
                "max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed",
                line.who === "you" ? "ml-auto bg-[#1d4a32] text-[#f3fff0]" : "bg-[#0e2418] text-[#d7f5c4]",
              )}
            >
              {line.text}
            </p>
          ))}
        </div>
        <div className="flex items-end gap-2 border-t border-[#1a3d2a] p-2">
          <textarea
            value={said}
            onChange={(e) => setSaid(e.target.value)}
            placeholder="Buy $25 of a name on the book"
            rows={1}
            className="min-h-11 flex-1 resize-none rounded-full bg-[#0e2418] px-4 py-3 text-sm text-[#f3fff0] outline-none placeholder:text-[#6f947c]"
          />
          <button type="submit" className="h-11 shrink-0 rounded-full bg-[#c6f56a] px-4 text-sm font-semibold text-[#10210c]">
            Send
          </button>
        </div>
      </form>

      <section className="grid gap-3 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              makeAgent();
            }}
            className="rounded-[22px] border border-white/[0.08] bg-[#10131c] p-5"
          >
            <p className="text-sm font-semibold">Make an agent</p>
            <p className="mt-1 text-xs text-muted">You name it and bound it. It writes a queue. You press sign.</p>
            <input value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder="Name" className={cn(field, "mt-3")} />
            <textarea
              value={draftSay}
              onChange={(e) => setDraftSay(e.target.value)}
              placeholder="Mandate"
              className={cn(field, "mt-2 min-h-20 py-3")}
            />
            <label className="mt-3 block text-[11px] tracking-[0.14em] text-subtle uppercase">Job</label>
            <select value={draftJob} onChange={(e) => setDraftJob(e.target.value as Job)} className={cn(field, "mt-1")}>
              {JOBS.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-muted">{JOBS.find((j) => j.id === draftJob)?.line}</p>
            <div className="mt-3 flex gap-1">
              {(["buy", "sell"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setDraftSide(side)}
                  className={cn("min-h-9 rounded-full px-3 text-xs font-semibold", draftSide === side ? "bg-accent text-accent-fg" : "glass text-muted")}
                >
                  {side}
                </button>
              ))}
            </div>
            <label className="mt-3 block text-[11px] tracking-[0.14em] text-subtle uppercase">Action</label>
            <div className="mt-1 flex flex-wrap gap-1">
              {ACTIONS.map((a) => (
                <button key={a.id} type="button" onClick={() => setDraftAction(a.id)} className={cn("min-h-8 rounded-full px-3 text-xs font-semibold", draftAction === a.id ? "bg-white text-black" : "glass text-muted")}>
                  {a.title}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted">{ACTIONS.find((a) => a.id === draftAction)?.line}</p>
            <label className="mt-3 block text-[11px] tracking-[0.14em] text-subtle uppercase">Order</label>
            <div className="mt-1 flex flex-wrap gap-1">
              {ORDER_TYPES.map((o) => (
                <button key={o.id} type="button" onClick={() => setDraftOrder(o.id)} className={cn("min-h-8 rounded-full px-3 text-xs font-semibold", draftOrder === o.id ? "bg-white text-black" : "glass text-muted")}>
                  {o.title}
                </button>
              ))}
            </div>
            {draftOrder !== "market" ? (
              <input value={draftPx} onChange={(e) => setDraftPx(e.target.value)} inputMode="decimal" placeholder="Price" className={cn(field, "mt-2")} />
            ) : null}
            {draftAction === "pay" ? (
              <input value={draftTo} onChange={(e) => setDraftTo(e.target.value)} placeholder="Solana address" className={cn(field, "mt-2 font-mono text-xs")} />
            ) : null}
            <label className="mt-3 block text-[11px] tracking-[0.14em] text-subtle uppercase">Max USD</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={usd}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) setUsd(n);
              }}
              className={cn(field, "mt-1")}
            />
            <div className="mt-3 flex flex-wrap gap-1">
              {(book.length ? book : names).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setWatch((cur) => (cur.includes(n.symbol) ? cur.filter((s) => s !== n.symbol) : [...cur, n.symbol]))}
                  className={cn("min-h-8 rounded-full px-2 font-mono text-[11px]", watch.includes(n.symbol) ? "bg-accent text-accent-fg" : "glass text-muted")}
                >
                  {n.symbol}
                </button>
              ))}
            </div>
            <p className="mt-2 font-mono text-xs text-subtle">
              {JOBS.find((j) => j.id === draftJob)?.title} · {draftSide} · ${usd}
              {watch.length ? ` · ${watch.join(" ")}` : " · every name"}
            </p>
            <button type="submit" className="mt-4 min-h-11 w-full rounded-full bg-accent text-sm font-semibold text-accent-fg">
              Create
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              bringOne();
            }}
            className="rounded-[22px] border border-white/[0.08] bg-[#10131c] p-5"
          >
            <p className="text-sm font-semibold">Bring one</p>
            <p className="mt-1 text-xs text-muted">Paste JSON. name, mandate, job, maxUsd, side, symbols.</p>
            <textarea
              value={bring}
              onChange={(e) => setBring(e.target.value)}
              placeholder='{"name":"Night desk","mandate":"Watch the cheap print","job":"discount","maxUsd":25,"side":"buy","symbols":["NVDA"]}'
              className={cn(field, "mt-3 min-h-28 py-3 font-mono text-xs")}
            />
            <button type="submit" className="mt-3 min-h-11 w-full rounded-full border border-white/15 text-sm font-semibold">
              Bring it in
            </button>
          </form>
        </div>

        <div className="space-y-3">
          <div className="rounded-[22px] border border-white/[0.08] bg-[#10131c] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Roster</h2>
                <p className="font-mono text-[11px] text-subtle">{waiting} waiting on a signature</p>
              </div>
              <button type="button" onClick={lookNow} className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg">
                Look now
              </button>
            </div>
            {ordered.length === 0 ? <p className="mt-3 text-sm text-muted">No agent yet. Name one, or arm a ready desk.</p> : null}
            <ul className="mt-2">
              {ordered.map((e) => {
                const Icon = JOB_ICON[e.job] ?? Binoculars;
                const on = made === e.id;
                const last = e.log[0]?.text;
                return (
                  <li key={e.id} className={cn("mt-2 rounded-2xl border border-white/[0.06] px-2 py-2", on && "glass")}>
                    <button type="button" onClick={() => setMade(on ? null : e.id)} className="flex w-full items-center gap-3 py-1 text-left">
                      <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", e.queue ? "bg-accent text-accent-fg" : "glass")}>
                        <Icon className="size-4" strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{e.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {e.armed === false ? "Paused" : e.queue ? `${e.queue.side} ${e.queue.symbol} · ${e.queue.why}` : "Watching"}
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-subtle">{last ?? "Nothing written yet."}</span>
                      </span>
                      <span className="font-mono text-sm tabular-nums">{e.queue ? `$${e.queue.usd}` : `$${e.maxUsd}`}</span>
                    </button>
                    <div className="mt-2 flex gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          patchEnvelope(e.id, { armed: e.armed === false });
                          setEnvs(listEnvelopes());
                        }}
                        className="min-h-9 rounded-full border border-white/15 px-3 text-xs font-semibold"
                      >
                        {e.armed === false ? "Arm" : "Pause"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          dropEnvelope(e.id);
                          setEnvs(listEnvelopes());
                          if (made === e.id) setMade(null);
                        }}
                        className="min-h-9 rounded-full px-3 text-xs font-semibold text-down"
                      >
                        Delete
                      </button>
                    </div>
                    {e.queue?.action === "lend" ? (
                      <div className="px-1 pt-2 pb-1">
                        <a href="/xstocks" className="flex min-h-12 w-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-fg">
                          Open xStocks market
                        </a>
                      </div>
                    ) : e.queue ? (
                      <div className="px-1 pt-2 pb-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runMade(e)}
                          className="min-h-12 w-full rounded-full bg-accent text-sm font-semibold text-accent-fg disabled:opacity-50"
                        >
                          {busy ? "Waiting for the wallet…" : `Sign · $${e.queue.usd}`}
                        </button>
                      </div>
                    ) : (
                      <p className="px-1 pt-2 text-xs text-subtle">Nothing moves until you sign.</p>
                    )}
                  </li>
                );
              })}
            </ul>

            {env ? (
              <div className="mt-4 border-t border-white/[0.08] pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">{env.job}</p>
                    <h3 className="mt-1 text-2xl tracking-tight">{env.name}</h3>
                    {env.mandate ? <p className="mt-1 text-sm text-muted">{env.mandate}</p> : null}
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                  <div className="rounded-2xl glass px-3 py-2">
                    <dt className="text-[11px] text-subtle">Max</dt>
                    <dd className="font-mono">${env.maxUsd}</dd>
                  </div>
                  <div className="rounded-2xl glass px-3 py-2">
                    <dt className="text-[11px] text-subtle">Side</dt>
                    <dd className="font-mono">{env.side}</dd>
                  </div>
                  <div className="rounded-2xl glass px-3 py-2">
                    <dt className="text-[11px] text-subtle">Names</dt>
                    <dd className="truncate font-mono">{env.symbols.length ? env.symbols.join(" ") : "All"}</dd>
                  </div>
                </dl>
                <div className="mt-3 max-h-36 overflow-y-auto font-mono text-xs">
                  {env.log.length === 0 ? <p className="text-subtle">Nothing written yet.</p> : null}
                  {env.log.map((l, i) => (
                    <p key={`${l.at}-${i}`} className="border-t border-white/[0.06] py-1.5 text-muted first:border-0">
                      {l.text}
                    </p>
                  ))}
                </div>
                {env.job === "clerk" ? (
                  <div className="mt-3 font-mono text-xs">
                    {Object.keys(sheet).length === 0 ? <p className="text-subtle">The sheet is empty.</p> : null}
                    {Object.entries(sheet).map(([k, v]) => (
                      <p key={k} className="truncate border-t border-white/[0.06] py-1.5 text-muted first:border-0">
                        {k} {v}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <AgentComputer names={book} envelopeId={env?.id ?? null} />
        </div>
      </section>

      <section>
        <p className="mb-2 px-1 text-sm font-semibold">Ready desks</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {READY.map((desk) => {
          const Icon = desk.icon;
          const row = envs.find((e) => e.name === desk.title && e.job === desk.job);
          const on = Boolean(row && made === row.id);
          return (
            <div
              key={desk.id}
              className={cn("rounded-[22px] border border-white/10 bg-[#10131c] p-4", on && "ring-1 ring-accent")}
            >
              <span className={cn("grid size-9 place-items-center rounded-full", row ? "bg-accent text-accent-fg" : "glass")}>
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <p className="mt-3 text-sm font-semibold">{desk.title}</p>
              <p className="mt-1 text-[11px] leading-snug text-muted">{desk.line}</p>
              <p className="mt-2 font-mono text-xs tabular-nums text-subtle">
                {row?.queue
                  ? `${row.queue.side} ${row.queue.symbol} $${row.queue.usd}`
                  : row
                    ? desk.holdCap
                      ? `cap $${row.maxUsd}`
                      : "watching"
                    : "off"}
              </p>
              {desk.id === "book" && Object.keys(sheet).length > 0 ? (
                <ul className="mt-2 space-y-1 font-mono text-[11px] text-muted">
                  {Object.entries(sheet)
                    .slice(0, 6)
                    .map(([k, v]) => (
                      <li key={k} className="truncate">
                        {k} {v}
                      </li>
                    ))}
                </ul>
              ) : null}
              <button
                type="button"
                onClick={() => armReady(desk)}
                className="mt-3 min-h-11 w-full rounded-full bg-accent text-sm font-semibold text-accent-fg"
              >
                Arm
              </button>
            </div>
          );
        })}
        </div>
      </section>

      <section>
        <p className="mb-1 px-1 text-sm font-semibold">Playbook</p>
        <p className="mb-2 px-1 text-xs text-muted">A contract is the cap, the action, and the order. The agent can ask. You still sign.</p>
        {(draftOrder !== "market" || true) && (
          <div className="mb-2 flex flex-wrap gap-2">
            <input value={draftPx} onChange={(e) => setDraftPx(e.target.value)} inputMode="decimal" placeholder="Limit or stop price" className="min-h-10 flex-1 rounded-full bg-[#1c1c1e] px-4 text-sm outline-none" />
            <input value={draftTo} onChange={(e) => setDraftTo(e.target.value)} placeholder="Pay address" className="min-h-10 min-w-0 flex-[1.4] rounded-full bg-[#1c1c1e] px-4 font-mono text-xs outline-none" />
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {STRATEGIES.map((s) => {
            const on = envs.some((e) => e.strategy === s.id && e.armed !== false);
            return (
              <div key={s.id} className={cn("rounded-[22px] border border-white/10 bg-[#10131c] p-4", on && "ring-1 ring-accent")}>
                <p className="text-sm font-semibold">{s.title}</p>
                <p className="mt-1 text-[11px] leading-snug text-muted">{s.line}</p>
                <p className="mt-2 font-mono text-[11px] text-subtle">
                  {s.action} · {s.order}
                  {s.symbols.length ? ` · ${s.symbols.join(" ")}` : ""}
                </p>
                <button type="button" onClick={() => armStrategy(s)} className="mt-3 min-h-11 w-full rounded-full bg-accent text-sm font-semibold text-accent-fg">
                  {on ? "Update" : "Accept"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {JOBS.map((j) => {
          const Icon = JOB_ICON[j.id];
          const on = draftJob === j.id;
          return (
            <button
              key={j.id}
              type="button"
              onClick={() => setDraftJob(j.id)}
              className={cn(
                "rounded-[22px] border border-white/[0.08] bg-[#10131c] px-3 py-3 text-left",
                on && "ring-1 ring-accent",
              )}
            >
              <span className={cn("grid size-9 place-items-center rounded-full", on ? "bg-accent text-accent-fg" : "glass")}>
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <span className="mt-3 block text-sm font-semibold">{j.title}</span>
              <span className="mt-1 block text-[11px] leading-snug text-muted">{j.line}</span>
            </button>
          );
        })}
      </section>

      <section className="grid gap-2 sm:grid-cols-3">
        {rows.map((r) => {
          const Icon = BUILT_ICON[r.id];
          const on = !env && id === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                setMade(null);
                setId(r.id);
              }}
              className={cn(
                "flex items-center gap-3 rounded-[22px] border border-white/[0.08] bg-[#10131c] px-3 py-3 text-left",
                on && "ring-1 ring-accent",
              )}
            >
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", on ? "bg-accent text-accent-fg" : "glass")}>
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{r.title}</span>
                <span className="mt-0.5 block truncate text-xs text-muted">{r.line}</span>
              </span>
            </button>
          );
        })}
      </section>

      <section className="rounded-[22px] border border-white/[0.08] bg-[#10131c] p-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-semibold">Cap</p>
          <p className="font-mono text-sm tabular-nums">
            ${ask.toLocaleString("en-US", { maximumFractionDigits: 2 })}
            <span className="text-subtle"> / ${capNow}</span>
          </p>
        </div>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.08]"
          role="meter"
          aria-label="Amount against the cap"
          aria-valuemin={0}
          aria-valuemax={capNow}
          aria-valuenow={Math.min(ask, capNow)}
        >
          <div className="h-full rounded-full bg-accent" style={{ width: `${barPct}%` }} />
        </div>
        <div className="mt-3 flex gap-2">
          {[10, 25, 100].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setUsd(n)}
              className={cn("min-h-9 rounded-full px-3 font-mono text-xs", usd === n ? "bg-accent text-accent-fg" : "glass text-muted")}
            >
              ${n}
            </button>
          ))}
        </div>
      </section>

      {!env ? (
        <section className="rounded-[22px] border border-white/[0.08] bg-[#10131c] p-4 sm:p-5">
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Sign</p>
          <h3 className="mt-1 text-2xl tracking-tight">{move?.title}</h3>
          <p className="mt-1 text-sm text-muted">{move?.line}</p>
          {id === "daily" ? (
            <select value={picked?.symbol ?? ""} onChange={(e) => setSymbol(e.target.value)} className={cn(field, "mt-3")}>
              {book.map((n) => (
                <option key={n.id} value={n.symbol}>
                  {n.symbol} · {formatUsd(n.last)}
                </option>
              ))}
            </select>
          ) : null}
          {id === "cheap" && cheap ? (
            <p className="mt-3 font-mono text-sm tabular-nums">
              {formatUsd(cheap.last)} token · {formatUsd(cheap.mark)} mark
            </p>
          ) : null}
          <div className="mt-3 flex gap-1">
            {(["USDC", "SOL"] as const).map((pay) => (
              <button
                key={pay}
                type="button"
                onClick={() => setPayWith(pay)}
                className={cn("min-h-9 rounded-full px-3 text-xs font-semibold", payWith === pay ? "bg-accent text-accent-fg" : "glass text-muted")}
              >
                Pay with {pay}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-1.5 text-sm">
            <p>
              <span className="text-muted">Tape </span>
              {gate?.tape || "Waiting on the book."}
            </p>
            <p>
              <span className="text-muted">Risk </span>
              {gate?.risk || "—"}
            </p>
            {prior ? (
              <p>
                <span className="text-muted">Last </span>
                {prior.memory.side} {prior.memory.symbol} ${prior.memory.usd}
              </p>
            ) : null}
            {gate?.blocked ? <p className="text-xs text-down">{gate.blocked}</p> : null}
          </div>
          <button
            type="button"
            disabled={busy || book.length === 0 || Boolean(gate?.blocked)}
            onClick={() => void run()}
            className="mt-4 min-h-12 w-full rounded-full bg-accent text-sm font-semibold text-accent-fg disabled:opacity-50"
          >
            {busy ? "Waiting for the wallet…" : gate?.blocked ? "Blocked" : `Sign · $${sendUsd}`}
          </button>
          {book.length === 0 ? <p className="mt-3 text-sm text-muted">PreStocks did not answer. Nothing to sign.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
