import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { runInstruction } from "@/lib/agent-run";
import { parseSpawn } from "@/lib/agent-spawn";
import { recentMemories } from "@/lib/agent-memory";
import { createWorker, dropWorker, listWorkers, logWorker, patchWorker, type Worker } from "@/lib/agent-workspace";
import { assignAgentWallet } from "@/lib/coffer-agent";
import { houseSend, agentTransfer } from "@/lib/solana-native";
import { bookOrWarn } from "@/lib/agent-ledger";
import { explainPayment } from "@/lib/payment-error";
import { laneLine } from "@/lib/lane";
import { connectPhantom, rpc, rpcVia } from "@/lib/phantom";
import { agentStake, fundPurse, loadClearing } from "@/lib/clearing";
import { payUsdc } from "@/lib/solana-pay";
import { frozenWhy } from "@/lib/desk-freeze";
import { phoenixBook, type PhoenixMarket } from "@/lib/phoenix-book";
import { hlBook } from "@/lib/hl-book";
import { SLOT_MS } from "@/lib/slot";
import { liveLines } from "@/lib/agent-check";
import { prepareBill } from "@/lib/agent-rail/sdk";
import { loadSettlements } from "@/lib/x402-proof";
import { solPerps } from "@/lib/deriv-field";
import { topOfBook } from "@/lib/top-book";
import { ensurePasskey } from "@/lib/passkey";
import { runPrestock } from "@/lib/prestock";
import { shortBook, signMarketShort } from "@/lib/short-market";
import { connectWallet } from "@/lib/wallets";
import { bookSignals, sized, type BookSignal } from "@/lib/book-strategies";
import { armPro, loadPro } from "@/lib/pro-desk";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { wrappedUsdc } from "@/lib/vault-wrap";
import { KINDS, VENUES, kindOf, openBrief, type AgentKind } from "@/lib/agent-kinds";
import { AgentHarness } from "@/components/agent-harness";
import { AgentKit } from "@/components/agent-kit";
import { AgentSign } from "@/components/agent-sign";
import { FloorDesk } from "@/components/floor-desk";
import { PlaybookDesk } from "@/components/playbook-desk";
import { ForgeDesk } from "@/components/advisors/forge-desk";
import { RoboDesk } from "@/components/robo-desk";
import type { AdvisorOrder } from "@/lib/advisors";
import { ActorDesk } from "@/components/actor-desk";
import { AgentChat } from "@/components/agent-chat";
import { type StudioDesk } from "@/components/agent-studio";
import { cn } from "@/lib/utils";

function asSignal(order: AdvisorOrder): BookSignal {
  return {
    symbol: order.symbol,
    mint: order.mint,
    side: order.side,
    why: order.side === "sell" ? "rich" : "discount",
    premium: order.premium,
    last: order.last,
  };
}

const SIZES = [1, 5, 25, 100] as const;

function dollarsIn(text: string, fallback: number): number {
  const m = text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (!m) return fallback;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(5000, Math.round(n));
}

function SlideApprove({ disabled, label, onApprove }: { disabled: boolean; label: string; onApprove: () => void }) {
  const [x, setX] = useState(0);
  return (
    <div className="relative h-14 overflow-hidden rounded-2xl border border-white/10 bg-black/40">
      <div className="pointer-events-none absolute top-1 bottom-1 left-1 grid size-12 place-items-center rounded-xl bg-white text-lg font-semibold text-black shadow-[0_8px_20px_rgb(0_0_0/0.35)]" style={{ transform: `translateX(${x * 1.8}px)` }}>
        →
      </div>
      <p className="pointer-events-none grid h-full place-items-center text-sm text-white/70">{label}</p>
      <input
        type="range"
        min={0}
        max={100}
        value={x}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (next >= 96) {
            setX(0);
            onApprove();
            return;
          }
          setX(next);
        }}
        onPointerUp={() => setX(0)}
        className="absolute inset-0 cursor-ew-resize opacity-0"
      />
    </div>
  );
}

function Proposal({
  row,
  name,
  busy,
  onSign,
  onSkip,
}: {
  row: Worker;
  name: HouseListing | undefined;
  busy: boolean;
  onSign: () => void;
  onSkip: () => void;
}) {
  if (!row.queue) return null;
  const lean = name ? Math.max(0, Math.min(100, Math.round(Math.abs(name.premium) * 100))) : 0;
  return (
    <div className="max-w-[92%] rounded-[24px] border border-white/10 bg-[#141414] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[15px] font-semibold">{row.queue.side === "sell" ? "Sell" : "Buy"} {row.queue.symbol}</p>
          <p className="mt-0.5 font-mono text-sm text-white/70">${row.queue.usd}{name ? ` · last ${formatUsd(name.last)}` : ""}</p>
        </div>
        <p className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/70">Waiting for you</p>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-white/75">{row.queue.why}</p>
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-[11px] text-white/40">
          <span>Distance from the mark</span>
          <span>{name ? formatPremium(name.premium) : "—"}</span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-white" style={{ width: `${lean}%` }} /></div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-white/45">Wrong if you wanted a different size. The slide opens your wallet for ${row.queue.usd}. It does not raise it.</p>
      <div className="mt-3">
        <SlideApprove disabled={busy} label={busy ? "Waiting on the wallet" : "Slide to sign"} onApprove={onSign} />
      </div>
      <button type="button" disabled={busy} onClick={onSkip} className="mt-2 h-11 w-full text-sm text-white/50">
        Skip
      </button>
    </div>
  );
}

function stamp(at: string) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function phoenixLine(row: PhoenixMarket, side: string, size: string): string {
  const mark = row.mark > 0 ? `$${row.mark.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "not priced";
  return [
    `${row.symbol} perpetual, ${side}.`,
    `Mark ${mark}. Max ${row.leverage}×. ${row.isolated ? "Isolated." : "That market is not isolated-only."}`,
    `Size ${size}.`,
    "Preview only. This agent cannot send a Phoenix order. Your wallet still signs it, on the trade ticket.",
  ].join("\n");
}

async function phoenixPreview(text: string): Promise<string | null> {
  if (!/\bphoenix\b/i.test(text)) return null;
  const rows = await phoenixBook();
  const order = text.match(/\b(buy|sell|long|short)\b(?:\s+\$?([\d.]+))?\s+([A-Za-z]{2,12})\b/i);
  if (order) {
    const symbol = order[3].toUpperCase();
    const row = rows.find((item) => item.symbol.toUpperCase() === symbol);
    if (!row) return `${symbol} is not on the Phoenix book. Nothing was prepared.`;
    return phoenixLine(row, /sell|short/i.test(order[1]) ? "short" : "long", order[2] ? order[2] : "not set");
  }
  const named = text.match(/\b(?:phoenix|perps)\s+([A-Za-z]{2,12})\b/i);
  if (named && !/^(book|markets)$/i.test(named[1])) {
    const row = rows.find((item) => item.symbol.toUpperCase() === named[1].toUpperCase());
    if (!row) return `${named[1].toUpperCase()} is not on the Phoenix book.`;
    return `${row.symbol} · ${row.name}\nMark ${row.mark > 0 ? `$${row.mark.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—"}\n${row.leverage}× · ${row.kind}\nRead only.`;
  }
  const top = rows.filter((row) => row.mark > 0).slice(0, 8);
  if (!top.length) return "Phoenix did not return a book.";
  return `${top.map((row) => `${row.symbol}  $${row.mark.toLocaleString("en-US", { maximumFractionDigits: 2 })}  ${row.leverage}×`).join("\n")}\n\nSay short SOL on Phoenix for a preview. Nothing here signs.`;
}

const BOOKS = [
  "Phoenix — Solana perps. Say phoenix, or short SOL on Phoenix.",
  "Hyperliquid — crypto, gold, FX, indexes. Say hl GOLD.",
  "Liquify — Jupiter against Raydium, ranked by raw output. Say route SOL. A rank is not a fill.",
  "Pacifica — Solana perps, read live. Say pacifica SOL.",
  "check — this agent, right now. A listing is not a pass.",
  "A preview never signs. A spot buy still waits for your wallet.",
].join("\n");

async function hlPreview(text: string): Promise<string | null> {
  if (!/\bhyperliquid\b|\bhl\b/i.test(text)) return null;
  const rows = await hlBook();
  const order = text.match(/\b(buy|sell|long|short)\b(?:\s+\$?([\d.]+))?\s+([A-Za-z0-9]{2,12})\b/i);
  const named = text.match(/\b(?:hyperliquid|hl)\s+([A-Za-z0-9]{2,12})\b/i);
  const symbol = (order?.[3] || named?.[1] || "").toUpperCase();
  if (symbol && !/^(BOOK|MARKETS)$/.test(symbol)) {
    const row = rows.find((item) => item.label.toUpperCase() === symbol || item.id.toUpperCase() === symbol);
    if (!row) return `${symbol} is not on the Hyperliquid book this desk read.`;
    const mark = row.mark > 0 ? `$${row.mark.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "not priced";
    const side = order ? (/sell|short/i.test(order[1]) ? "short" : "long") : "read";
    return [
      `${row.label} on Hyperliquid, ${row.kind}.`,
      `Mark ${mark}. Max ${row.maxLeverage}×.${row.funding != null ? ` Funding ${row.funding}.` : ""}`,
      side === "read" ? "Read only." : `You said ${side}${order?.[2] ? `, size ${order[2]}` : ""}.`,
      "Preview only. Hyperliquid clears it. This agent cannot send it.",
    ].join("\n");
  }
  const top = rows.filter((row) => row.mark > 0).slice(0, 8);
  if (!top.length) return "Hyperliquid did not return a book.";
  return `${top.map((row) => `${row.label}  $${row.mark.toLocaleString("en-US", { maximumFractionDigits: 2 })}  ${row.kind}`).join("\n")}\n\nSay hl GOLD for one market. Nothing here signs.`;
}

async function pacificaPreview(text: string): Promise<string | null> {
  if (!/\bpacifica\b/i.test(text)) return null;
  const named = text.match(/\bpacifica\s+([A-Za-z0-9]{1,16})\b/i);
  if (named) {
    const top = await topOfBook({ data: { venue: "pacifica", symbol: named[1].toUpperCase() } });
    if (!top) return `${named[1].toUpperCase()} did not return a Pacifica book. Nothing was prepared.`;
    return `Pacifica ${named[1].toUpperCase()}\nBid ${top.bid.toLocaleString("en-US", { maximumFractionDigits: 4 })} · Ask ${top.ask.toLocaleString("en-US", { maximumFractionDigits: 4 })}\nSpread ${top.spreadBps.toFixed(1)} bps\nRead only. This agent cannot send it.`;
  }
  const book = await solPerps();
  const rows = book.pacifica.filter((row) => row.price > 0).slice(0, 8);
  if (!rows.length) return "Pacifica did not return prices.";
  return `${rows.map((row) => `${row.symbol}  $${row.price.toLocaleString("en-US", { maximumFractionDigits: 4 })}`).join("\n")}\n\nSay pacifica SOL for the live book. Nothing here signs.`;
}

export function AgentFloor({ names }: { names: HouseListing[] }) {
  const book = useMemo(() => names.filter((n) => n.venue === "prestocks" && n.last > 0), [names]);
  const wallet = useWallet();
  const [rows, setRows] = useState<Worker[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentJob, setAgentJob] = useState("");
  const [kind, setKind] = useState<AgentKind>("analysis");
  const [desk, setDesk] = useState<StudioDesk | "studio">("studio");
  const [proOn, setProOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(false);
  const end = useRef<HTMLDivElement | null>(null);
  const owner = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  const [purseUsd, setPurseUsd] = useState(0);
  const [clearing, setClearing] = useState("");
  const [queued, setQueued] = useState(0);
  const selected = rows.find((r) => r.id === id) ?? null;
  const thread = [...(selected?.log ?? [])].reverse();

  useEffect(() => {
    if (window.location.hash === "#trade") setDesk("trade");
    setProOn(Boolean(loadPro()?.armed));
  }, []);

  useEffect(() => {
    let live = true;
    const pull = () => {
      loadClearing()
        .then((h) => {
          if (!live) return;
          const house = h as { pubkey?: string; purses?: Array<{ owner: string; name: string; usd: number }> };
          setClearing(house.pubkey || "");
          const mine = (house.purses || []).find((p) => p.owner === owner && selected && p.name === selected.name);
          setPurseUsd(mine?.usd || 0);
        })
        .catch(() => undefined);
    };
    pull();
    const t = window.setInterval(pull, 15_000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, [owner, selected?.name]);

  useEffect(() => {
    let live = true;
    const pull = () => {
      const token = window.localStorage.getItem("senda.harness.token") || "";
      if (!token) {
        if (live) setQueued(0);
        return;
      }
      fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ method: "desk" }),
      })
        .then((res) => res.json())
        .then((body: { result?: { queued?: number } }) => {
          if (live) setQueued(Number(body.result?.queued) || 0);
        })
        .catch(() => undefined);
    };
    pull();
    const t = window.setInterval(pull, 15_000);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, [desk]);

  const played = useRef("");

  function purseKey(who: string, name: string) {
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24) || "agent";
    return `${who}:${id}`;
  }

  async function addBalance(usd: number) {
    if (!selected || !clearing) return;
    setBusy(true);
    try {
      const who = owner || (await connectPhantom());
      if (!owner) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "The wallet did not stay.");
      }
      const paid = await payUsdc({
        owner: who,
        to: clearing,
        usd,
        memo: `Senda clear purse ${selected.name.replace(/[^A-Za-z0-9 ]/g, "").slice(0, 24)}`,
      });
      const opened = await fundPurse({ data: { owner: who, sig: paid.signature, name: selected.name, usd } });
      setPurseUsd(opened.usd);
      toast.success(`${selected.name} has $${opened.usd.toFixed(2)}.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The balance did not land.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!selected?.auto || !owner || purseUsd < 0.01 || book.length === 0) return;
    if (Date.now() - (selected.lastStakeAt || 0) < 60 * 60 * 1000) return;
    const hour = `${selected.id}:${Math.floor(Date.now() / 3_600_000)}`;
    if (played.current === hour) return;
    played.current = hour;
    const named = book.filter((n) => {
      const hay = selected.purpose.toLowerCase();
      return selected.symbols.includes(n.symbol) || hay.includes(n.symbol.toLowerCase()) || (n.name.length > 3 && hay.includes(n.name.toLowerCase()));
    });
    const pool = named.length ? named : book;
    const row = [...pool].sort((a, b) => (a.premium ?? 0) - (b.premium ?? 0))[0];
    if (!row) return;
    const side: "yes" | "no" = selected.side === "sell" || (row.premium ?? 0) > 0.02 ? "no" : "yes";
    const usd = Math.min(purseUsd, Math.max(0.01, selected.maxUsd));
    const workerId = selected.id;
    patchWorker(workerId, { lastStakeAt: Date.now() });
    void agentStake({
      data: { owner, purseId: purseKey(owner, selected.name), symbol: row.symbol, mint: row.mint, tenor: "1h", side, usd },
    })
      .then((r) => {
        setPurseUsd(r.left);
        logWorker(workerId, `${side === "yes" ? "Above" : "Below"} ${row.symbol} for $${usd.toFixed(2)}. $${r.left.toFixed(2)} left.`);
        load(workerId);
      })
      .catch((e) => {
        played.current = "";
        patchWorker(workerId, { lastStakeAt: 0 });
        logWorker(workerId, e instanceof Error ? e.message : "The play did not land.");
        load(workerId);
      });
  }, [selected?.auto, selected?.id, selected?.lastStakeAt, selected?.purpose, selected?.side, selected?.maxUsd, purseUsd, owner, book]);

  function load(next?: string | null) {
    const all = listWorkers().map((r) => ({ ...r, notes: r.notes ?? "" }));
    setRows(all);
    setId(next === undefined ? (id && all.some((r) => r.id === id) ? id : (all[0]?.id ?? null)) : next);
  }

  useEffect(() => {
    const all = listWorkers().map((r) => ({ ...r, notes: r.notes ?? "" }));
    setRows(all);
    setId(all[0]?.id ?? null);
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [selected?.log.length, id]);

  function birth(name: string, purpose: string, madeBy?: string, usd = 0, nextKind: AgentKind = "analysis"): Worker {
    const card = kindOf(nextKind);
    const maxUsd = card.trades ? dollarsIn(purpose, usd) : dollarsIn(purpose, 0);
    const row = createWorker({
      name,
      purpose,
      kind: card.id,
      tools: card.trades && maxUsd > 0 ? ["book", "trade", "memory"] : ["book", "memory"],
      symbols: [],
      maxUsd,
      side: /\bsell\b/i.test(purpose) ? "sell" : "buy",
    });
    if (madeBy) patchWorker(row.id, { madeBy });
    const brief = openBrief(card.id, purpose);
    const pass = card.reads ? runInstruction(purpose, book, { side: row.side, maxUsd: row.maxUsd, symbols: [], trade: card.trades && maxUsd > 0 }) : null;
    const venue = card.reads
      ? VENUES.map((v) => `${v.name} · ${v.chain}. ${v.sign}`).join("\n")
      : "";
    const lines = [...brief, ...(pass?.lines ?? []), venue].filter(Boolean);
    logWorker(row.id, purpose, "you");
    logWorker(row.id, lines.join("\n"), "agent");
    patchWorker(row.id, { queue: pass?.queue ?? null, symbols: pass?.symbols ?? [] });
    void assignAgentWallet(row.id, row.name).then(() => load(row.id)).catch((error) => toast.error(error instanceof Error ? error.message : "Coffer did not open a wallet."));
    return { ...row, madeBy, notes: row.notes ?? "", queue: pass?.queue ?? null, symbols: pass?.symbols ?? [] };
  }

  async function jupiterLine(queue: Worker["queue"]): Promise<string | null> {
    if (!queue) return null;
    if (queue.side === "short") {
      const book = shortBook(queue.symbol);
      return book ? `Short ${queue.symbol} on ${book.label}. $${queue.usd} collateral, 2× unless that book caps it. You still sign. Selling the token is not this.` : `No short market on ${queue.symbol}. Selling the token is not a short.`;
    }
    const name = book.find((n) => n.symbol === queue.symbol);
    if (!name?.mint) return null;
    return laneLine(name.mint, name.symbol, queue.usd, "buy");
  }

  async function reply(row: Worker, text: string): Promise<{ text: string; open?: string }> {
    const spawn = parseSpawn(text);
    if (spawn) {
      const child = birth(spawn.name, spawn.purpose, row.name, dollarsIn(text, 0), row.kind ?? "analysis");
      const extra = await jupiterLine(child.queue);
      if (extra) logWorker(child.id, extra, "agent");
      return { text: `Made ${child.name}. It is open, and it already ran.\n${child.purpose}`, open: child.id };
    }
    const parts = text.trim().split(/\s+/);
    const op = parts[0]?.toLowerCase() ?? "";
    const rest = parts.slice(1).join(" ");
    if (op === "quote" || op === "route") {
      const name = book.find((n) => n.symbol.toLowerCase() === rest.toLowerCase());
      if (!name) return { text: "Name a symbol that is on the book. Example: route SOL" };
      return { text: await laneLine(name.mint, name.symbol, Math.max(1, row.maxUsd), "buy") };
    }
    if (op === "node" || op === "rpc") {
      const slot = await rpc("getSlot", []);
      return { text: `Slot ${String(slot)}. The node that answered is ${rpcVia()}. The next read starts there.` };
    }
    if (op === "tools") {
      return {
        text: "This agent reads. It does not hold a key.\nverify — live checks. A built ticket is not a pass.\nreceipts — settlements written on this phone\nroute SYMBOL — Liquify ranks Jupiter against Raydium\npacifica SOL — the live Pacifica book\nphoenix — Solana perps\nhl GOLD — Hyperliquid\n\nA preview never signs. A spot buy still waits for your signature.",
      };
    }
    if (op === "books" || op === "desk") return { text: BOOKS };
    if (op === "bill") {
      const who = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address || "";
      const usd = Number(rest) || 1;
      const prepared = prepareBill({
        kind: "platform",
        agent: row.name,
        payTo: who,
        usd,
        resource: "/agents",
        maxUsd: row.maxUsd,
        cap: spendCap(),
      });
      if (!prepared.ok) return { text: prepared.line };
      const ticket = prepared.requirement.accepts[0];
      return { text: `Bill ready. $${usd} exact USDC to ${ticket.payTo.slice(0, 4)}…${ticket.payTo.slice(-4)}. The wallet signs. The audit line is written after the transfer matches.\n${prepared.body}` };
    }
    if (op === "receipts") {
      const rows = loadSettlements();
      if (!rows.length) return { text: "No settlement on this phone. Pay an exact ticket. The receipt is written when the transfer matches." };
      return {
        text: rows.slice(0, 6).map((item) => `${item.transaction.slice(0, 8)}  $${(Number(item.amount) / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })}  ${item.payer.slice(0, 4)}… → ${item.payTo.slice(0, 4)}…`).join("\n"),
      };
    }
    if (op === "check" || op === "verify") {
      const who = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address || row.coffer?.address || "";
      const [pac, phx, trade] = await Promise.all([
        topOfBook({ data: { venue: "pacifica", symbol: "SOL" } }).catch(() => null),
        topOfBook({ data: { venue: "phoenix", symbol: "SOL" } }).catch(() => null),
        laneLine("So11111111111111111111111111111111111111112", "SOL", Math.min(25, Math.max(1, row.maxUsd || 25)), "buy").catch(() => null),
      ]);
      const bookHit = pac
        ? `Pacifica SOL mid $${pac.mid.toLocaleString("en-US", { maximumFractionDigits: 2 })}.`
        : phx
          ? `Phoenix SOL mid $${phx.mid.toLocaleString("en-US", { maximumFractionDigits: 2 })}.`
          : null;
      const settled = loadSettlements().find((item) => item.payer === who) ?? null;
      return { text: liveLines({ name: row.name, maxUsd: row.maxUsd, cap: spendCap(), wallet: who, book: bookHit, trade, settled }) };
    }
    const pacifica = await pacificaPreview(op === "pacifica" ? `pacifica ${rest}` : text);
    if (pacifica && (op === "pacifica" || /\bpacifica\b/i.test(text))) return { text: pacifica };
    const phoenix = await phoenixPreview(op === "phoenix" || op === "perps" ? `phoenix ${rest}` : text);
    if (phoenix && (op === "phoenix" || op === "perps" || /\bphoenix\b/i.test(text))) return { text: phoenix };
    const hl = await hlPreview(op === "hl" || op === "hyperliquid" ? `hl ${rest}` : text);
    if (hl && (op === "hl" || op === "hyperliquid" || /\bhyperliquid\b|\bhl\b/i.test(text))) return { text: hl };
    if (op === "slot") {
      const started = performance.now();
      const slot = await rpc("getSlot", [{ commitment: "processed" }]);
      const ms = Math.round(performance.now() - started);
      return { text: `Slot ${String(slot)}. The read took ${ms} ms. A send uses a processed blockhash. If that read is slower than ${SLOT_MS} ms, it asks again before the wallet signs.` };
    }
    if (op === "memory") {
      const mem = recentMemories();
      return { text: mem.length ? mem.map((m) => `${m.side} ${m.symbol} $${m.usd}`).join("\n") : "Nothing remembered in this browser." };
    }
    if (op === "vault") {
      const owner = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
      return {
        text: owner
          ? `Wrapped $${wrappedUsdc(owner).toFixed(2)} of ${owner.slice(0, 4)}…\nSpend cap $${spendCap()}. The USDC is still in the wallet.`
          : "No wallet is connected, so there is nothing to wrap.",
      };
    }
    if (op === "note") {
      if (!rest) return { text: "Write the note after the word note." };
      patchWorker(row.id, { notes: `${row.notes ? `${row.notes}\n` : ""}${rest}`.slice(0, 4000) });
      return { text: `Filed. ${rest}` };
    }
    const card = kindOf(row.kind);
    const canTrade = card.trades && row.maxUsd > 0;
    const usd = canTrade ? dollarsIn(text, row.maxUsd) : 0;
    if (canTrade && usd !== row.maxUsd) patchWorker(row.id, { maxUsd: usd });
    const pass = runInstruction(text, book, { side: row.side, maxUsd: canTrade ? usd : 0, symbols: row.symbols, trade: canTrade });
    const brief = openBrief(card.id, text);
    patchWorker(row.id, {
      queue: pass.queue,
      purpose: text,
      symbols: row.symbols.length ? row.symbols : pass.symbols,
      side: pass.queue && pass.queue.side !== "short" ? pass.queue.side : row.side,
    });
    const extra = await jupiterLine(pass.queue);
    const body = [...brief, ...pass.lines].join("\n");
    return { text: extra ? `${body}\n\n${extra}` : body };
  }

  async function makeOwn() {
    const purpose = agentJob.trim();
    if (!purpose) return toast.error("Say what this agent should do.");
    const row = birth(agentName.trim() || purpose.split(/[.\n]/)[0].slice(0, 28), purpose, undefined, dollarsIn(purpose, 0), kind);
    const extra = await jupiterLine(row.queue);
    if (extra) logWorker(row.id, extra, "agent");
    setAgentName("");
    setAgentJob("");
    load(row.id);
    toast.success(`${row.name} is on the desk.`);
  }

  async function say(text: string, existing?: Worker) {
    const clean = text.trim();
    if (!clean || working) return;
    const parent = existing ?? selected;
    const spawn = parseSpawn(clean);
    if (spawn && !parent) {
      const row = birth(spawn.name, spawn.purpose, undefined, dollarsIn(clean, 0), kind);
      const extra = await jupiterLine(row.queue);
      if (extra) logWorker(row.id, extra, "agent");
      setDraft("");
      load(row.id);
      return;
    }
    setWorking(true);
    setDraft("");
    try {
      const row = parent;
      if (!row) return;
      logWorker(row.id, clean, "you");
      const answer = await reply(row, clean);
      logWorker(row.id, answer.text, "agent");
      load(answer.open ?? row.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The agent did not answer.");
    } finally {
      setWorking(false);
    }
  }

  async function sign(row: Worker) {
    if (!row.queue) return;
    const heldDesk = frozenWhy();
    if (heldDesk) return toast.error(heldDesk);
    const name = book.find((n) => n.symbol === row.queue?.symbol);
    if (!name) return toast.error("That name is not on the book.");
    setBusy(true);
    try {
      await ensurePasskey(row.queue.usd);
      const existing = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
      const who = existing || (await connectPhantom());
      if (!existing) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "Could not keep the address.");
      }
      if (row.queue.side === "short") {
        const venue = shortBook(row.queue.symbol);
        if (!venue) throw new Error("No short market on that name.");
        let trader = "";
        if (venue.kind === "base") {
          const evm = wallet.w.links.find((l) => l.kind === "evm")?.address ?? "";
          trader = evm || (await connectWallet("metamask")).address;
          if (!evm) {
            const linked = wallet.linkChain(trader, "MetaMask", "evm");
            if (!linked.ok && linked.error !== "Already linked.") throw new Error(linked.error || "Could not keep MetaMask.");
          }
        }
        const done = await signMarketShort({ book: venue, usd: row.queue.usd, owner: who, trader });
        logWorker(row.id, `Signed short ${row.queue.symbol} $${row.queue.usd} on ${done.where}. ${done.id.slice(0, 8)}.`, "agent");
        patchWorker(row.id, { queue: null });
        load(row.id);
        toast.success(`Short signed. ${done.id.slice(0, 8)}…`);
        return;
      }
      const done = await runPrestock({ owner: who, mint: name.mint, side: row.queue.side, usd: row.queue.usd, price: name.last, symbol: name.symbol });
      logWorker(row.id, `Signed ${row.queue.side} ${name.symbol} $${row.queue.usd}. ${done.signature.slice(0, 8)}.`, "agent");
      patchWorker(row.id, { queue: null });
      load(row.id);
      toast.success(`Signed. ${done.signature.slice(0, 8)}…`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The wallet did not sign.");
    } finally {
      setBusy(false);
    }
  }

  async function signSignal(row: BookSignal, usd = 25) {
    const heldDesk = frozenWhy();
    if (heldDesk) return toast.error(heldDesk);
    const amount = sized(usd, spendCap());
    if (!(amount > 0)) {
      toast.error("The cap leaves nothing to sign.");
      return;
    }
    setBusy(true);
    try {
      await ensurePasskey(amount);
      const who = owner || (await connectPhantom());
      if (!owner) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "The wallet did not stay.");
      }
      const done = await runPrestock({ owner: who, mint: row.mint, side: row.side, usd: amount, price: row.last, symbol: row.symbol });
      toast.success(`${row.side === "buy" ? "Bought" : "Sold"} ${row.symbol}. ${done.signature.slice(0, 8)}…`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The strategy did not sign.");
    } finally {
      setBusy(false);
    }
  }

  async function signProposal(row: { symbol: string; side: "buy" | "sell" | "send"; usd: number; to?: string; memo?: string }) {
    const heldDesk = frozenWhy();
    if (heldDesk) return toast.error(heldDesk);
    setBusy(true);
    try {
      await ensurePasskey(row.usd);
      const who = owner || (await connectPhantom());
      if (!owner) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "The wallet did not stay.");
      }
      if (row.side === "send") {
        if (!row.to) throw new Error("No address on that send.");
        const done = await payUsdc({ owner: who, to: row.to, usd: row.usd, memo: row.memo || "Senda agent send" });
        toast.success(`Sent $${row.usd}. ${done.signature.slice(0, 8)}…`);
        return;
      }
      const name = names.find((item) => item.symbol.toLowerCase() === row.symbol.toLowerCase());
      if (!name?.mint) return toast.error("That name is not on the book. Nothing was signed.");
      const done = await runPrestock({ owner: who, mint: name.mint, side: row.side, usd: row.usd, price: name.last, symbol: name.symbol });
      toast.success(`${row.side === "buy" ? "Bought" : "Sold"} ${name.symbol}. ${done.signature.slice(0, 8)}…`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The wallet did not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[calc(100dvh-12.5rem-env(safe-area-inset-bottom))] min-h-[24rem] flex-col bg-[#05060a] text-white lg:h-[calc(100dvh-4.5rem)]">
      <div className="mx-2 mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            armPro();
            setProOn(true);
            setDesk("trade");
          }}
          className="h-9 rounded-full bg-white px-4 text-sm font-semibold text-black"
        >
          {proOn ? "Pro is on · Trading" : "Upgrade to Pro"}
        </button>
        <p className="truncate text-[11px] text-white/40">One signature. The agent queues inside your cap, up to $500. The wallet still signs.</p>
      </div>
      {desk === "studio" ? (
        <AgentChat
          names={names}
          workers={rows}
          busy={busy}
          owner={owner}
          onOpenDesk={setDesk}
          onOpenAgent={(next) => {
            setId(next);
            setDesk("any");
          }}
          onSign={(row) => void signProposal(row)}
        />
      ) : (
      <>
      <div className="glass-dark mx-2 mt-2 flex items-center gap-1 overflow-x-auto rounded-full px-2 py-1">
        <button
          type="button"
          onClick={() => {
            armPro();
            setProOn(true);
            setDesk("trade");
          }}
          className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", proOn ? "bg-[#d7e36a] text-black" : "bg-white text-black")}
        >
          {proOn ? "Pro on" : "Upgrade to Pro"}
        </button>
        <button type="button" onClick={() => setDesk("studio")} className="h-9 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-black">Team</button>
        <button type="button" onClick={() => setDesk("floor")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "floor" ? "bg-white text-black" : "text-white/55")}>Floor</button>
        <button type="button" onClick={() => setDesk("any")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "any" ? "bg-white text-black" : "text-white/55")}>Agents</button>
        <button type="button" onClick={() => setDesk("play")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "play" ? "bg-white text-black" : "text-white/55")}>Playbook</button>
        <button type="button" onClick={() => setDesk("robo")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "robo" ? "bg-white text-black" : "text-white/55")}>Robo</button>
        <button type="button" onClick={() => setDesk("forge")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "forge" ? "bg-white text-black" : "text-white/55")}>Forge</button>
        <button type="button" onClick={() => setDesk("trade")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "trade" ? "bg-white text-black" : "text-white/55")}>Trading</button>
        <button type="button" onClick={() => setDesk("kit")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "kit" ? "bg-white text-black" : "text-white/55")}>Kit</button>
        <button type="button" onClick={() => setDesk("harness")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "harness" ? "bg-white text-black" : "text-white/55")}>Harness{queued > 0 ? ` ${queued}` : ""}</button>
        <button type="button" onClick={() => setDesk("actors")} className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-semibold", desk === "actors" ? "bg-white text-black" : "text-white/55")}>Actors</button>
        <Link to="/agents/meter" className="flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold text-white/55">Meter</Link>
        <Link to="/agents/grants" className="flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-semibold text-white/55">Grants</Link>
        <span className="ml-2 hidden shrink-0 text-xs text-white/35 sm:inline">{desk === "floor" ? "The floor writes the strategy. You set the promise and the cap. Phantom signs." : desk === "play" ? "Your sentence. Pool price and volume. Phantom signs." : desk === "forge" ? "Strategies, a sealed devnet agent, or a launch. Mainnet USDC still needs your signature." : desk === "robo" ? "Shipped traders. Forge is where yours live." : desk === "kit" ? "An outside agent can look and queue. It never gets a key." : desk === "harness" ? "The token lets an agent queue. You still sign." : desk === "trade" ? "You sign the live trade. Paper stays on the other switch." : "Name it. Tell it the job. Come back to it."}</span>
      </div>
      {desk === "floor" ? <FloorDesk names={names} /> : desk === "play" ? <PlaybookDesk names={names} /> : desk === "actors" ? <ActorDesk /> : desk === "kit" ? <AgentKit /> : desk === "harness" ? <AgentHarness /> : desk === "forge" ? <ForgeDesk names={names} busy={busy} onSign={(order) => void signSignal(asSignal(order), order.usd)} /> : desk === "robo" ? <RoboDesk names={names} busy={busy} onOpenForge={() => setDesk("forge")} onSign={(order) => void signSignal(asSignal(order), order.usd)} /> : desk === "trade" ? <TradeAgents names={names} /> : (
      <>
      <div className="flex items-center gap-2 overflow-x-auto border-b border-white/10 px-3 py-2">
        <span className="shrink-0 px-2 font-mono text-[11px] tracking-[0.18em] text-accent uppercase">Agent</span>
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setId(row.id)}
            className={cn("flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm", row.id === id ? "bg-white text-black" : "bg-white/6 text-white/70")}
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", row.queue ? "bg-accent" : "bg-emerald-400")} />
            <span className="text-left">
              <span className="block">{row.name}</span>
              {row.madeBy ? <span className="block text-[10px] opacity-60">by {row.madeBy}</span> : null}
            </span>
          </button>
        ))}
        <button type="button" onClick={() => setId(null)} className="shrink-0 rounded-full px-3 py-1.5 text-sm text-white/50">
          + New
        </button>
      </div>

      {!selected ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          <div className="mx-auto grid w-full max-w-[1400px] gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div>
              <p className="font-mono text-[11px] tracking-[0.22em] text-accent uppercase">New agent</p>
              <h1 className="mt-2 font-display text-4xl tracking-tight xl:text-5xl">Make one for the job. Not for a size.</h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/50">
                Analysis, marketing, a business call, a trip, a portfolio read. Money is not required. A trading agent can take a size later, and even then you sign.
              </p>
              <div className="mt-4 rounded-2xl border border-white/10 p-3">
                <p className="text-sm font-semibold">Discount buys. Rich sells.</p>
                <p className="mt-1 text-xs text-white/45">At least 2% through the mark. $25 or the cap, whichever is smaller. You sign each one.</p>
                <ul className="mt-2 space-y-1">
                  {bookSignals(book).map((row) => (
                    <li key={`${row.why}:${row.mint}`} className="flex items-center justify-between gap-2">
                      <span className="text-sm">{row.side === "buy" ? "Buy" : "Sell"} {row.symbol} <span className="font-mono text-[11px] text-white/40">{(row.premium * 100).toFixed(1)}%</span></span>
                      <button type="button" disabled={busy} onClick={() => void signSignal(row)} className="min-h-9 rounded-full bg-accent px-3 text-xs font-semibold text-accent-fg disabled:opacity-40">Sign</button>
                    </li>
                  ))}
                </ul>
                {bookSignals(book).length === 0 ? <p className="mt-2 text-xs text-white/40">Nothing is 2% through its mark.</p> : null}
              </div>
              <div className="mt-6 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {KINDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setKind(card.id);
                      if (!agentJob.trim()) setAgentJob(card.example);
                    }}
                    className={cn("rounded-2xl border px-4 py-3 text-left", kind === card.id ? "border-accent bg-white/8" : "border-white/10 hover:bg-white/5")}
                  >
                    <span className="block text-sm font-semibold">{card.title}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-white/45">{card.line}</span>
                  </button>
                ))}
              </div>
            </div>
            <form
              className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/4 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                makeOwn();
              }}
            >
              <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">{kindOf(kind).title}</p>
              <input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="Name" className="h-12 rounded-2xl border border-white/15 bg-black/40 px-4 text-base outline-none placeholder:text-white/30" />
              <textarea value={agentJob} onChange={(e) => setAgentJob(e.target.value)} placeholder={kindOf(kind).example} rows={4} className="rounded-2xl border border-white/15 bg-black/40 px-4 py-3 text-base leading-relaxed outline-none placeholder:text-white/30" />
              <button type="button" onClick={() => setAgentJob(kindOf(kind).example)} className="text-left text-xs text-white/45 underline-offset-2 hover:underline">
                Use the example
              </button>
              <button type="submit" className="h-12 rounded-2xl bg-white text-sm font-semibold text-black">
                Make this agent
              </button>
              <p className="text-xs leading-relaxed text-white/35">It runs once as soon as it exists. It stays in this browser, so you can come back to it. Nothing here asks the wallet.</p>
            </form>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex flex-col gap-3 border-b border-white/10 px-3 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-10">
              <div>
                <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">{kindOf(selected.kind ?? "desk").title}</p>
                <p className="mt-1 text-sm text-white/55">{kindOf(selected.kind ?? "desk").trades ? (selected.maxUsd > 0 ? `Can queue up to $${selected.maxUsd}. Wallet spend cap $${spendCap()}. You sign. It never holds the keys.` : "No size set. It reads. It does not queue. It never holds the keys.") : "No balance. It writes and it stays here. It never holds the keys."}</p>
                {selected.coffer ? (
                  <p className="mt-1 flex flex-wrap items-center gap-2 break-all font-mono text-[11px] text-white/45">
                    Coffer {selected.coffer.network} {selected.coffer.address}
                    {selected.coffer.network === "devnet" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const dest = selected.coffer?.address;
                          if (!dest) return;
                          setBusy(true);
                          void houseSend({ data: { to: dest, sol: 0.05 } })
                            .then(async (row) => {
                              const missed = await bookOrWarn({
                                signature: row.signature,
                                amountRaw: "50000000",
                                ccy: "SOL",
                                kind: "send",
                                bookgDt: new Date().toISOString().slice(0, 10),
                                dbtr: { Nm: "House", AcctId: "FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA", walletId: "wal_b0791dd8c1d32753c9" },
                                cdtr: { Nm: selected.name, AcctId: dest, walletId: selected.coffer?.id || "" },
                                purp: "AGNT",
                                ustrd: "House to agent. Devnet CLI.",
                                sts: "BOOK",
                              });
                              if (missed) toast.error(`Sent ${row.signature.slice(0, 8)}. The ledger did not file it. Do not send it again.`);
                              else toast.success(`CLI sent 0.05 SOL. ${row.signature.slice(0, 8)}…`);
                            })
                            .catch((error) => toast.error(explainPayment(error)))
                            .finally(() => setBusy(false));
                        }}
                        className="rounded-full border border-white/15 px-2 py-1 font-sans text-[11px] text-white"
                      >
                        Fund 0.05 from house
                      </button>
                    ) : null}
                  </p>
                ) : null}
                {selected.coffer?.network === "devnet" ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {rows.filter((row) => row.id !== selected.id && row.coffer?.network === "devnet" && row.coffer.address).map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          const from = selected.coffer;
                          const to = row.coffer;
                          if (!from || !to) return;
                          setBusy(true);
                          void agentTransfer({ data: { fromId: from.id, to: to.address, sol: 0.01 } })
                            .then(async (sent) => {
                              const missed = await bookOrWarn({
                                signature: sent.signature,
                                amountRaw: "10000000",
                                ccy: "SOL",
                                kind: "send",
                                bookgDt: new Date().toISOString().slice(0, 10),
                                dbtr: { Nm: selected.name, AcctId: from.address, walletId: from.id },
                                cdtr: { Nm: row.name, AcctId: to.address, walletId: to.id },
                                purp: "AGNT",
                                ustrd: `${selected.name} paid ${row.name}.`,
                                sts: "BOOK",
                              });
                              if (missed) toast.error(`Sent ${sent.signature.slice(0, 8)}. The ledger did not file it. Do not send it again.`);
                              else toast.success(`${selected.name} paid ${row.name}. ${sent.signature.slice(0, 8)}…`);
                            })
                            .catch((error) => toast.error(explainPayment(error)))
                            .finally(() => setBusy(false));
                        }}
                        className="rounded-full border border-white/15 px-2 py-1 text-[11px] text-white"
                      >
                        Pay 0.01 to {row.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {kindOf(selected.kind ?? "desk").trades ? (
              <div className="flex flex-wrap items-center justify-end gap-1">
                <p className="mr-2 font-mono text-xs text-white/40">${purseUsd.toFixed(2)} purse</p>
                {[5, 25].map((n) => (
                  <button key={n} type="button" disabled={busy || !clearing} onClick={() => void addBalance(n)} className="min-h-9 rounded-full bg-white/8 px-3 font-mono text-[11px] text-white/80 disabled:opacity-40">
                    Add ${n}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    patchWorker(selected.id, { auto: !selected.auto, lastStakeAt: selected.auto ? selected.lastStakeAt : 0 });
                    load(selected.id);
                  }}
                  className={cn("min-h-9 rounded-full px-3 text-[11px] font-semibold", selected.auto ? "bg-accent text-accent-fg" : "border border-white/15 text-white/70")}
                >
                  {selected.auto ? "On its own" : "Let it play"}
                </button>
              </div>
              ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
                {thread.length === 0 && !selected.queue ? <p className="text-sm text-white/35">Tell it a size and a name. It will wait.</p> : null}
                {thread.map((line, i) =>
                  (line.role ?? "agent") === "you" ? (
                    <div key={`${line.at}-${i}`} className="flex justify-end">
                      <div className="max-w-[80%] rounded-[22px] bg-white px-3.5 py-2.5 text-[15px] text-black">{line.text}</div>
                    </div>
                  ) : (
                    <div key={`${line.at}-${i}`} className="max-w-[90%]">
                      <p className="font-mono text-[10px] tracking-[0.14em] text-white/35 uppercase">
                        {selected.name} · {stamp(line.at)}
                      </p>
                      <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap text-white/85">{line.text}</p>
                    </div>
                  ),
                )}
                {selected.queue ? (
                  <Proposal
                    row={selected}
                    name={book.find((item) => item.symbol === selected.queue?.symbol)}
                    busy={busy}
                    onSign={() => void sign(selected)}
                    onSkip={() => {
                      patchWorker(selected.id, { queue: null });
                      logWorker(selected.id, "Skipped. Nothing was signed.", "agent");
                      load(selected.id);
                    }}
                  />
                ) : null}
                {working ? <p className="font-mono text-xs text-white/40">Reading.</p> : null}
                <div ref={end} />
              </div>
            </div>
            <AgentSign
              names={book}
              agentName={selected.name}
              onDone={(line) => {
                logWorker(selected.id, line, "agent");
                load(selected.id);
              }}
            />
            <form
              className="px-3 pb-3 lg:px-8"
              onSubmit={(e) => {
                e.preventDefault();
                void say(draft, selected);
              }}
            >
              <div className="senda-gloss mx-auto flex w-full max-w-4xl flex-col gap-2 rounded-[28px] p-2">
                <div className="flex gap-1.5 overflow-x-auto px-1">
                  {[
                    ["route SOL", "Route"],
                    ["phoenix", "Phoenix"],
                    ["check", "Verify"],
                    ["bill 1", "Bill"],
                    ...book.slice(0, 4).map((row) => [`${row.premium < 0 ? "buy" : "sell"} ${row.symbol} $${Math.max(1, selected.maxUsd || 25)}`, row.symbol] as [string, string]),
                  ].map(([fill, label]) => (
                    <button key={label} type="button" onClick={() => setDraft(fill)} className="h-8 shrink-0 rounded-full bg-white/8 px-3 font-mono text-[11px] text-white/80">
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="long SOL with $25"
                    className="h-12 min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-white/35"
                  />
                  <button type="submit" disabled={working || !draft.trim()} aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-lg font-semibold text-black disabled:opacity-40">
                    →
                  </button>
                </div>
              </div>
            </form>
          </div>
          <aside className="hidden w-[340px] shrink-0 flex-col border-l border-white/10 xl:flex">
            <div className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="font-mono text-[11px] tracking-[0.16em] text-white/40 uppercase">{kindOf(selected.kind ?? "desk").title}</p>
                {kindOf(selected.kind ?? "desk").trades ? (
                <div className="mt-2 flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      patchWorker(selected.id, { maxUsd: 0, queue: null });
                      load(selected.id);
                    }}
                    className={cn("rounded-full px-2.5 py-1 font-mono text-[11px]", selected.maxUsd === 0 ? "bg-accent text-accent-fg" : "bg-white/8 text-white/60")}
                  >
                    None
                  </button>
                  {SIZES.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        patchWorker(selected.id, { maxUsd: n });
                        load(selected.id);
                      }}
                      className={cn("rounded-full px-2.5 py-1 font-mono text-[11px]", selected.maxUsd === n ? "bg-accent text-accent-fg" : "bg-white/8 text-white/60")}
                    >
                      ${n}
                    </button>
                  ))}
                </div>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-white/45">{kindOf(selected.kind ?? "desk").line}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  dropWorker(selected.id);
                  const all = listWorkers();
                  setRows(all);
                  setId(all[0]?.id ?? null);
                }}
                className="text-xs text-white/35"
              >
                Delete
              </button>
            </div>
            {kindOf(selected.kind ?? "desk").reads ? (
            <ul className="min-h-0 flex-1 overflow-y-auto px-2">
              {book.map((n) => {
                const on = selected.symbols.includes(n.symbol);
                return (
                  <li key={n.symbol}>
                    <button
                      type="button"
                      onClick={() => {
                        const symbols = on ? selected.symbols.filter((s) => s !== n.symbol) : [...selected.symbols, n.symbol];
                        patchWorker(selected.id, { symbols });
                        load(selected.id);
                      }}
                      className={cn("flex w-full items-baseline justify-between rounded-xl px-3 py-2 text-left", on ? "bg-white/8" : "hover:bg-white/5")}
                    >
                      <span>
                        <span className="text-sm font-medium">{n.symbol}</span>
                        <span className="ml-2 font-mono text-[11px] text-white/40">{formatPremium(n.premium)}</span>
                      </span>
                      <span className="font-mono text-xs text-white/60">{formatUsd(n.last)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
                {openBrief(kindOf(selected.kind ?? "desk").id, selected.purpose).map((line) => (
                  <p key={line} className="mb-3 text-xs leading-relaxed text-white/55">{line}</p>
                ))}
              </div>
            )}
            {selected.notes ? <p className="border-t border-white/10 px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap text-white/50">{selected.notes}</p> : null}
          </aside>
        </div>
      )}
      </>
      )}
      </>
      )}
    </div>
  );
}
