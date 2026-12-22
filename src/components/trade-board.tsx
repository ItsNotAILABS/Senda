import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PanelLeft, PanelRight } from "lucide-react";
import { MarkFace } from "@/components/holding-cards";
import { toast } from "sonner";
import { DepthScreen } from "@/components/depth-screen";
import { PrintChart } from "@/components/print-chart";
import { PegLadder } from "@/components/peg-ladder";
import { PEGS } from "@/lib/peg-book";
import { PrintTape } from "@/components/print-tape";
import { RiskStrip } from "@/components/risk-strip";
import { holdTrade } from "@/lib/offline-rail";
import { placeTwap } from "@/lib/jup-recurring";
import { connectPhantom, liveSolAddress, mintDecimals, pickOwner, readChain } from "@/lib/phantom";
import { SOL } from "@/lib/jup-sign";
import { priorityId, priorityPlan, setPriorityId, type PriorityId } from "@/lib/priority-pick";
import { USDC } from "@/lib/jup-exec";
import { placeLimit } from "@/lib/jup-limit";
import { runPrestock } from "@/lib/prestock";
import { formatUsd, getHouse, HOUSE_FALLBACK, type HouseListing } from "@/lib/sol-house";
import { findLaunched, launched } from "@/lib/launched";
import { loadPulse, loadTape, UNIVERSE, type BoardName } from "@/lib/universe";
import { kalshiPage } from "@/lib/kalshi-book";
import { predictPage, signPrediction } from "@/lib/cash-predict";
import { fieldBooks } from "@/lib/predict-field";
import { hlBook } from "@/lib/hl-book";
import { cexPerps, solPerps } from "@/lib/deriv-field";
import { PERP_MARKETS, loadPerpBook } from "@/lib/jup-perps";
import { polyShelf } from "@/lib/poly-book";
import { watchTape } from "@/lib/live-tape";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { leadName, leadWallet, connectWallet, rememberWallet, signingAddress, watchAccount, chosenAccount, type WalletId } from "@/lib/wallets";
import { frozenWhy } from "@/lib/desk-freeze";
import { ensurePasskey } from "@/lib/passkey";
import { nextAsk, planLegs, readTradeSeats } from "@/lib/seat-trade";
import { readHarnessToken } from "@/lib/harness-token";
import { cn } from "@/lib/utils";

type Name = { symbol: string; name: string; mint: string; price: number; change: number; book: string; href?: string; depthId?: string };

function fromHouse(row: HouseListing): Name {
  return {
    symbol: row.symbol,
    name: row.name,
    mint: row.mint,
    price: row.last,
    change: row.change24h == null ? 0 : row.change24h * 100,
    book: row.venue === "prestocks" ? "PreStocks" : "Tessera",
  };
}

function bookOf(group: BoardName["group"]): string {
  if (group === "listed") return "Listed";
  if (group === "stake") return "Stakes";
  if (group === "crypto") return "Crypto";
  return "PreStocks";
}

function seedNames(): Name[] {
  const by = new Map<string, Name>();
  for (const row of UNIVERSE) {
    by.set(row.mint, { symbol: row.symbol, name: row.symbol, mint: row.mint, price: 0, change: 0, book: bookOf(row.group) });
  }
  for (const row of HOUSE_FALLBACK.filter((item) => item.mint && item.last > 0)) by.set(row.mint, fromHouse(row));
  for (const row of EXTRA) if (!by.has(row.mint)) by.set(row.mint, row);
  for (const row of PEGS) {
    const prev = by.get(row.mint);
    by.set(row.mint, { symbol: row.symbol, name: row.name, mint: row.mint, price: prev?.price || 0, change: prev?.change || 0, book: row.book });
  }
  return [...by.values()];
}

export type BookId = "PreStocks" | "Spot" | "Tessera" | "Held" | "Crypto" | "Listed" | "Stakes" | "Stables" | "Metals" | "FX" | "Commodities" | "Predict" | "Kalshi" | "Forecast" | "Manifold" | "Limitless" | "Hyperliquid" | "Okx" | "Dydx" | "JupPerps" | "Pacifica" | "Phoenix" | "Watch";

const MARKETS: { id: BookId; label: string }[] = [
  { id: "PreStocks", label: "PreStocks" },
  { id: "Spot", label: "Spot" },
  { id: "Crypto", label: "Crypto" },
  { id: "Listed", label: "Stocks" },
  { id: "Stakes", label: "Stakes" },
  { id: "Stables", label: "Stables" },
  { id: "Metals", label: "Metals" },
  { id: "FX", label: "FX" },
  { id: "Commodities", label: "Commodities" },
  { id: "Predict", label: "Polymarket" },
  { id: "Kalshi", label: "Kalshi" },
  { id: "Forecast", label: "Forecast" },
  { id: "Manifold", label: "Manifold" },
  { id: "Limitless", label: "Limitless" },
  { id: "Hyperliquid", label: "Hyperliquid" },
  { id: "JupPerps", label: "Jupiter perps" },
  { id: "Okx", label: "OKX" },
  { id: "Dydx", label: "dYdX" },
  { id: "Pacifica", label: "Pacifica" },
  { id: "Phoenix", label: "Phoenix" },
  { id: "Tessera", label: "Tessera" },
  { id: "Held", label: "Held" },
  { id: "Watch", label: "Watch" },
];

const HOME: BookId[] = ["PreStocks", "Spot", "Crypto", "Listed", "Stables", "FX", "Hyperliquid", "Pacifica", "Phoenix", "JupPerps"];

const EXTRA: Name[] = [
  { symbol: "PAXG", name: "Gold", mint: "5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW", price: 0, change: 0, book: "Metals" },
  { symbol: "SLV", name: "Silver", mint: "iy11ytbSGcUnrjE6Lfv78TFqxKyUESfku1FugS9ondo", price: 0, change: 0, book: "Metals" },
  { symbol: "EURC", name: "Euro", mint: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", price: 0, change: 0, book: "FX" },
  { symbol: "VGBP", name: "Pound", mint: "5H4voZhzySsVvwVYDAKku8MZGuYBC7cXaBKDPW4YHWW1", price: 0, change: 0, book: "FX" },
  { symbol: "VCHF", name: "Franc", mint: "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", price: 0, change: 0, book: "FX" },
  { symbol: "MXNe", name: "Peso", mint: "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa", price: 0, change: 0, book: "FX" },
  { symbol: "XLEx", name: "Energy", mint: "Xs54CrhmpVp6uxZXwgSTegrRH2kShh88XFPzgf4BExu", price: 0, change: 0, book: "Commodities" },
  { symbol: "XOMx", name: "Exxon", mint: "XsaHND8sHyfMfsWPj6kSdd5VwvCayZvjYgKmmcNL5qh", price: 0, change: 0, book: "Commodities" },
  { symbol: "CVXx", name: "Chevron", mint: "XsNNMt7WTNA2sV3jrb1NNfNgapxRF5i4i6GcnTRRHts", price: 0, change: 0, book: "Commodities" },
];

const SEEDED: Name[] = seedNames();

function openedMint(find?: string): string {
  const needle = (find || "").trim();
  if (!needle) return SOL;
  const hit = SEEDED.find((row) => row.mint === needle || row.symbol.toLowerCase() === needle.toLowerCase());
  return hit?.mint || needle;
}

const ORDERS = [
  { id: "market", label: "Market Execution" },
  { id: "twap", label: "TWAP" },
  { id: "buy-limit", label: "Buy Limit" },
  { id: "sell-limit", label: "Sell Limit" },
  { id: "buy-stop", label: "Buy Stop" },
  { id: "sell-stop", label: "Sell Stop" },
] as const;

type OrderId = (typeof ORDERS)[number]["id"];

type TwapRow = { id: string; symbol: string; slices: number };

const CABS = "senda.cabinets.v1";
const WATCHLIST = "senda.watchlist.v1";
const RAILS = "senda.terminal.rails";
const HARNESS = "senda.harness.token";

type Mission = { id: string; strategyId: string; leftToday: number; status: string };

async function harness(token: string, method: string, params: Record<string, unknown> = {}) {
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ method, params }),
  });
  const body = (await res.json()) as { result?: Record<string, unknown>; error?: string };
  if (!res.ok || !body.result) throw new Error(body.error || "The harness did not answer.");
  return body.result;
}

function readIds<T extends string>(key: string, allow: readonly T[], fallback: T[]): T[] {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) || "[]") as unknown;
    if (!Array.isArray(raw)) return fallback;
    const next = raw.filter((id): id is T => typeof id === "string" && (allow.length === 0 ? id.length > 20 : allow.includes(id as T)));
    return next.length ? next : fallback;
  } catch {
    return fallback;
  }
}

function shelf(symbol: string, name: string, mint: string): string {
  if (/backpack securities|prestock|pre-ipo/i.test(name)) return "PreStocks";
  if (/xstock/i.test(name) || (mint.startsWith("Xs") && /x$/i.test(symbol))) return "Listed";
  if (/staked/i.test(name)) return "Stakes";
  return "Crypto";
}

function isQuote(book: string): boolean {
  return book === "Predict" || book === "Kalshi" || book === "Forecast" || book === "Manifold" || book === "Limitless";
}

function isMark(book: string): boolean {
  return book === "Hyperliquid" || book === "Okx" || book === "Dydx" || book === "JupPerps" || book === "Pacifica" || book === "Phoenix";
}

function keptBook(prev: string | undefined, next: string): string {
  if (prev && (isQuote(prev) || isMark(prev))) return prev;
  if (prev === "Spot" || prev === "PreStocks" || prev === "Tessera" || prev === "Metals" || prev === "FX" || prev === "Stables" || prev === "Commodities") return prev;
  return next;
}

function inBook(row: Name, id: BookId, watch: Set<string>): boolean {
  if (id === "Watch") return watch.has(row.mint);
  if (id === "Spot") return row.book === "Spot" || row.symbol === "SOL" || row.symbol === "ETH" || row.symbol === "BTC";
  return row.book === id;
}

function px(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 1000) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return n.toPrecision(4);
}

/** A menu that opens over the page. It does not cover the ticket, so Buy and Sell still receive the tap. */
function Drop({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (id: string) => void;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ top: 0, left: 0, width: 160 });
  const current = options.find((row) => row.id === value)?.label || label;

  useEffect(() => {
    if (!open) return;
    function down(event: PointerEvent) {
      const node = event.target instanceof Node ? event.target : null;
      if (!node) return;
      if (btn.current?.contains(node) || menu.current?.contains(node)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open]);

  function toggle() {
    const rect = btn.current?.getBoundingClientRect();
    if (rect) setAt({ top: rect.bottom + 2, left: rect.left, width: Math.max(rect.width, 196) });
    setOpen((on) => !on);
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={toggle}
        className="flex h-7 min-w-0 flex-1 items-center justify-between gap-2 border border-[#3d4354] bg-[#131722] px-2 text-left text-[12px] text-[#d1d4dc]"
      >
        <span className="truncate">{current}</span>
        <span className="text-[10px] text-[#787b86]">{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <ul ref={menu} className="fixed z-[81] max-h-64 overflow-auto border border-[#3d4354] bg-[#1e222d] py-1 shadow-lg" style={{ top: at.top, left: at.left, width: at.width }}>
          {options.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(row.id);
                  setOpen(false);
                }}
                className={cn("block w-full px-2 py-1.5 text-left text-[12px] hover:bg-[#2a2e39]", row.id === value ? "text-[#2962ff]" : "text-[#d1d4dc]")}
              >
                {row.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

type Bracket = {
  id: string;
  mint: string;
  symbol: string;
  side: "buy" | "sell";
  sl: number;
  tp: number;
  usd: number;
  at: number;
};

const BRACKETS = "senda.brackets.v1";

function readBrackets(): Bracket[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(BRACKETS) || "[]") as Bracket[];
    return Array.isArray(rows) ? rows.filter((row) => row && typeof row.mint === "string" && (row.sl > 0 || row.tp > 0)) : [];
  } catch {
    return [];
  }
}

function writeBrackets(rows: Bracket[]) {
  window.localStorage.setItem(BRACKETS, JSON.stringify(rows.slice(0, 24)));
}

function bracketHit(row: Bracket, price: number): "stop" | "take" | "" {
  if (!(price > 0)) return "";
  if (row.sl > 0 && (row.side === "buy" ? price <= row.sl : price >= row.sl)) return "stop";
  if (row.tp > 0 && (row.side === "buy" ? price >= row.tp : price <= row.tp)) return "take";
  return "";
}

/** The trade ticket. A name is on the chart before a wallet is connected. */
export function TradeBoard({ focus, find }: { focus?: BookId; find?: string }) {
  const wallet = useWallet();
  const [seat, setSeat] = useState("");
  useEffect(() => watchAccount(() => setSeat(chosenAccount())), []);
  const owner = useMemo(() => pickOwner(wallet.w.links), [wallet.w.links, seat]);
  const [names, setNames] = useState<Name[]>(SEEDED);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(() => openedMint(find));
  const [buyUsd, setBuyUsd] = useState(25);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [order, setOrder] = useState<OrderId>("market");
  const [spanMin, setSpanMin] = useState(30);
  const [slices, setSlices] = useState(3);
  const [twaps, setTwaps] = useState<TwapRow[]>([]);
  const [buying, setBuying] = useState(false);
  const [priority, setPriority] = useState<PriorityId>("off");
  useEffect(() => {
    const pull = () => setPriority(priorityId());
    pull();
    window.addEventListener("senda-priority", pull);
    return () => window.removeEventListener("senda-priority", pull);
  }, []);
  const [arm, setArm] = useState(false);
  const [flash, setFlash] = useState<"buy" | "sell" | "">("");
  useEffect(() => {
    try {
      const rows = JSON.parse(window.localStorage.getItem("senda.twap.v1") || "[]");
      if (Array.isArray(rows)) {
        setTwaps(rows.filter((row) => row && typeof row.symbol === "string" && typeof row.slices === "number"));
      }
    } catch {
      /* a bad schedule is ignored */
    }
    setBrackets(readBrackets());
  }, []);
  const [pane, setPane] = useState<"book" | "depth">("book");
  const [usdc, setUsdc] = useState(0);
  const [open, setOpen] = useState<BookId[]>(HOME);
  const [active, setActive] = useState<BookId>(focus && HOME.includes(focus) ? focus : "PreStocks");
  useEffect(() => {
    if (!focus) return;
    setActive(focus);
    setOpen((cur) => (cur.includes(focus) ? cur : [...cur, focus]));
  }, [focus]);
  const [watch, setWatch] = useState<string[]>([]);
  const [bookOpen, setBookOpen] = useState(true);
  const [boxOpen, setBoxOpen] = useState(true);
  const [usdText, setUsdText] = useState("25.00");
  const [sl, setSl] = useState("");
  const [tp, setTp] = useState("");
  const [brackets, setBrackets] = useState<Bracket[]>([]);
  const [atPrice, setAtPrice] = useState("");
  const [actor, setActor] = useState("wallet");
  const [missions, setMissions] = useState<Mission[]>([]);
  const [depth, setDepth] = useState(180);
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<Name[]>([]);

  useEffect(() => {
    const allow = MARKETS.map((row) => row.id);
    const saved = readIds(CABS, allow, HOME);
    const onlyHouse = saved.every((id) => id === "PreStocks" || id === "Spot");
    const next = onlyHouse ? ([...new Set([...HOME, ...saved])] as BookId[]) : saved;
    if (focus && allow.includes(focus) && !next.includes(focus)) next.push(focus);
    setOpen(next);
    setActive(focus && allow.includes(focus) ? focus : next[0] || "PreStocks");
    if (next.join() !== saved.join()) window.localStorage.setItem(CABS, JSON.stringify(next));
    setWatch(readIds(WATCHLIST, [] as string[], []));
    try {
      const rails = JSON.parse(window.localStorage.getItem(RAILS) || "") as { book?: boolean; box?: boolean };
      if (typeof rails.book === "boolean") setBookOpen(rails.book);
      if (typeof rails.box === "boolean") setBoxOpen(rails.box);
    } catch {
      /* a missing rail just stays open */
    }
    const token = readHarnessToken(owner);
    if (!token) return;
    harness(token, "list_missions")
      .then((row) => setMissions(((row.missions as Mission[]) || []).filter((m) => m.status === "open")))
      .catch(() => undefined);
  }, [focus]);

  useEffect(() => {
    const q = typed.trim();
    if (!editing || q.length < 1) {
      setFound([]);
      return;
    }
    const local = names.filter((row) => `${row.symbol} ${row.name}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
    const house = findLaunched(q).map((row) => ({
      symbol: row.symbol,
      name: row.name,
      mint: row.mint,
      price: row.supply > 0 ? row.valuation / row.supply : 0,
      change: 0,
      book: "Crypto" as const,
    }));
    const seen = new Set<string>();
    setFound([...house, ...local].filter((row) => {
      if (seen.has(row.mint)) return false;
      seen.add(row.mint);
      return true;
    }).slice(0, 8));
    if (q.length < 2) return;
    let live = true;
    const id = window.setTimeout(() => {
      void fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(q)}`, { headers: { accept: "application/json" } })
        .then((res) => (res.ok ? res.json() : []))
        .then((rows: Array<{ id?: string; symbol?: string; name?: string; usdPrice?: number }>) => {
          if (!live || !Array.isArray(rows)) return;
          const extra = rows
            .filter((row) => row.id && row.symbol)
            .slice(0, 8)
            .map((row) => ({
              symbol: row.symbol || "",
              name: row.name || row.symbol || "",
              mint: row.id || "",
              price: Number(row.usdPrice) || 0,
              change: 0,
              book: "Crypto",
            }));
          if (extra.length) {
            const kept = findLaunched(q).map((row) => ({
              symbol: row.symbol,
              name: row.name,
              mint: row.mint,
              price: row.supply > 0 ? row.valuation / row.supply : 0,
              change: 0,
              book: "Crypto" as const,
            }));
            const seen = new Set(kept.map((row) => row.mint));
            setFound([...kept, ...extra.filter((row) => !seen.has(row.mint))].slice(0, 8));
          }
        })
        .catch(() => undefined);
    }, 160);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [typed, editing, names]);

  function chooseName(row: Name) {
    setNames((cur) => (cur.some((item) => item.mint === row.mint) ? cur : [row, ...cur]));
    setPick(row.mint);
    setArm(false);
    setEditing(false);
    setTyped("");
    setFound([]);
  }

  useEffect(() => {
    const needle = (find || "").trim();
    if (!needle) return;
    const known = SEEDED.find((row) => row.mint === needle || row.symbol.toLowerCase() === needle.toLowerCase());
    const minted = findLaunched(needle)[0];
    if (known) setPick(known.mint);
    else if (minted) {
      chooseName({
        symbol: minted.symbol,
        name: minted.name,
        mint: minted.mint,
        price: minted.supply > 0 ? minted.valuation / minted.supply : 0,
        change: 0,
        book: "Crypto",
      });
    } else {
      setPick(needle);
      setNames((cur) => (cur.some((item) => item.mint === needle || item.symbol.toLowerCase() === needle.toLowerCase()) ? cur : [{ symbol: needle.length >= 32 ? needle.slice(0, 4) : needle, name: needle.length >= 32 ? needle.slice(0, 4) : needle, mint: needle, price: 0, change: 0, book: "Crypto" }, ...cur]));
    }
    let live = true;
    if (!known) {
      void fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(needle)}`, { headers: { accept: "application/json" } })
        .then((res) => (res.ok ? res.json() : []))
        .then((rows: Array<{ id?: string; symbol?: string; name?: string; usdPrice?: number; stats24h?: { priceChange?: number } }>) => {
          if (!live || !Array.isArray(rows)) return;
          const hit = rows.find((row) => row.id === needle) || rows.find((row) => row.symbol?.toLowerCase() === needle.toLowerCase());
          if (!hit?.id || !hit.symbol) return;
          chooseName({
            symbol: hit.symbol,
            name: hit.name || hit.symbol,
            mint: hit.id,
            price: Number(hit.usdPrice) || 0,
            change: Number(hit.stats24h?.priceChange) || 0,
            book: "Crypto",
          });
        })
        .catch(() => undefined);
    }
    return () => {
      live = false;
    };
  }, [find]);

  useEffect(() => {
    let live = true;
    getHouse()
      .then((rows) => {
        if (!live || !rows.length) return;
        setNames((cur) => {
          const byMint = new Map(cur.map((row) => [row.mint, row]));
          for (const row of rows.filter((item) => item.mint && item.last > 0).map(fromHouse)) {
            const prev = byMint.get(row.mint);
            byMint.set(row.mint, prev ? { ...prev, price: row.price || prev.price, change: row.change || prev.change, book: row.book, name: row.name || prev.name } : row);
          }
          return [...byMint.values()];
        });
      })
      .catch(() => undefined);
    loadPulse()
      .then((pulse) => {
        if (!live) return;
        setNames((cur) => {
          const byMint = new Map(cur.map((row) => [row.mint, row]));
          for (const row of pulse.rows) {
            const prev = byMint.get(row.mint);
            const book = row.group === "listed" ? "Listed" : row.group === "stake" ? "Stakes" : row.group === "crypto" ? "Crypto" : prev?.book || "PreStocks";
            byMint.set(row.mint, {
              symbol: row.symbol,
              name: prev?.name || row.symbol,
              mint: row.mint,
              price: row.price,
              change: row.change,
              book: keptBook(prev?.book, book),
            });
          }
          return [...byMint.values()];
        });
      })
      .catch(() => undefined);
    loadTape()
      .then((tape) => {
        if (!live) return;
        setNames((cur) => {
          const byMint = new Map(cur.map((row) => [row.mint, row]));
          for (const row of tape) {
            if (!(row.price > 0)) continue;
            const prev = byMint.get(row.mint);
            const book = row.group === "listed" ? "Listed" : row.group === "stake" ? "Stakes" : row.group === "crypto" ? "Crypto" : prev?.book || "PreStocks";
            byMint.set(row.mint, {
              symbol: row.symbol,
              name: prev?.name || row.symbol,
              mint: row.mint,
              price: row.price,
              change: row.change,
              book: keptBook(prev?.book, book),
            });
          }
          return [...byMint.values()];
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    return watchTape((rows) => {
      setNames((cur) => {
        const byMint = new Map(cur.map((row) => [row.mint, row]));
        const ranked = [...rows].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 2000);
        for (const row of ranked) {
          if (!row.id || row.id.length < 32) continue;
          const prev = byMint.get(row.id);
          const lane = shelf(row.symbol, row.name || row.symbol, row.id);
          byMint.set(row.id, {
            symbol: row.symbol,
            name: row.name || prev?.name || row.symbol,
            mint: row.id,
            price: row.price || prev?.price || 0,
            change: row.change ?? prev?.change ?? 0,
            book: keptBook(prev?.book, lane),
            href: prev?.href,
          });
        }
        return [...byMint.values()];
      });
    });
  }, []);

  useEffect(() => {
    let live = true;
    polyShelf()
      .then((rows) => {
        if (!live || !rows.length) return;
        setNames((cur) => {
          const byMint = new Map(cur.map((row) => [row.mint, row]));
          for (const row of rows) {
            const mint = `poly:${row.id}`;
            byMint.set(mint, {
              symbol: row.category || "Event",
              name: row.question && row.question !== row.title ? `${row.title} — ${row.question}` : row.title,
              mint,
              price: row.last || 0,
              change: row.change || 0,
              book: "Predict",
              href: `https://polymarket.com/event/${row.eventSlug || row.slug}`,
              depthId: row.yesToken || undefined,
            });
          }
          return [...byMint.values()];
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    function put(rows: Name[]) {
      if (!live || !rows.length) return;
      setNames((cur) => {
        const byMint = new Map(cur.map((row) => [row.mint, row]));
        for (const row of rows) byMint.set(row.mint, row);
        return [...byMint.values()];
      });
    }
    void kalshiPage({ data: { limit: 160 } })
      .then((page) => {
        put(
          page.rows
            .filter((row) => (row.last ?? row.ask ?? 0) > 0)
            .map((row) => ({
              symbol: row.category || "Kalshi",
              name: row.yes && row.yes !== row.title ? `${row.title} — ${row.yes}` : row.title,
              mint: `kalshi:${row.ticker}`,
              price: row.last ?? row.ask ?? 0,
              change: 0,
              book: "Kalshi",
              href: `https://kalshi.com/markets/${row.event.toLowerCase()}`,
            })),
        );
      })
      .catch(() => undefined);
    void predictPage({ data: { limit: 160 } })
      .then((page) => {
        put(
          page.rows
            .filter((row) => (row.last ?? row.ask ?? 0) > 0)
            .map((row) => ({
              symbol: row.category || "Forecast",
              name: row.yes && row.yes !== row.title ? `${row.title} — ${row.yes}` : row.title,
              mint: `jup:${row.ticker}`,
              price: row.last ?? row.ask ?? 0,
              change: 0,
              book: "Forecast",
              href: "",
            })),
        );
      })
      .catch(() => undefined);
    void fieldBooks()
      .then((books) => {
        put(books.manifold.map((row) => ({ ...row, mint: `mani:${row.id}`, change: 0, book: "Manifold" })));
        put(books.limitless.map((row) => ({ ...row, mint: `lim:${row.id}`, change: 0, book: "Limitless" })));
      })
      .catch(() => undefined);
    void hlBook()
      .then((rows) => {
        const ranked = rows.filter((row) => row.mark > 0).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
        const world = ranked.filter((row) => row.kind !== "crypto");
        const crypto = ranked.filter((row) => row.kind === "crypto").slice(0, 120);
        put(
          [...world, ...crypto].map((row) => ({
            symbol: row.label,
            name: row.kind === "crypto" ? `${row.label} perpetual` : `${row.label} · ${row.kind} · 24/7`,
            mint: `hl:${row.dex}:${row.id}`,
            price: row.mark,
            change: row.change ?? 0,
            book: "Hyperliquid",
            href: `https://app.hyperliquid.xyz/trade/${encodeURIComponent(row.label)}`,
          })),
        );
      })
      .catch(() => undefined);
    void cexPerps()
      .then((books) => {
        put(books.okx.map((row) => ({ ...row, mint: `okx:${row.symbol}`, book: "Okx" })));
        put(books.dydx.map((row) => ({ ...row, mint: `dydx:${row.symbol}`, book: "Dydx" })));
      })
      .catch(() => undefined);
    void solPerps()
      .then((books) => {
        put(books.pacifica.map((row) => ({ ...row, mint: `pac:${row.symbol}`, book: "Pacifica" })));
        put(books.phoenix.map((row) => ({ ...row, mint: `phx:${row.symbol}`, book: "Phoenix" })));
      })
      .catch(() => undefined);
    void Promise.all(
      PERP_MARKETS.map(async (market) => {
        const book = await loadPerpBook(market.mint);
        return {
          symbol: market.asset,
          name: `${market.name} perpetual`,
          mint: `jup-perp:${market.asset}`,
          price: book.stats.price,
          change: book.stats.change24h || 0,
          book: "JupPerps",
          href: "/invest?desk=perps",
        };
      }),
    )
      .then((rows) => put(rows.filter((row) => row.price > 0)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!owner) {
      setUsdc(0);
      return;
    }
    let live = true;
    readChain(owner)
      .then((chain) => {
        if (live) setUsdc(chain.tokens.find((t) => t.symbol === "USDC")?.ui ?? 0);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [owner]);

  const watched = useMemo(() => new Set(watch), [watch]);
  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    return names.filter((row) => row.mint && inBook(row, active, watched) && (!query || `${row.symbol} ${row.name} ${row.book}`.toLowerCase().includes(query)));
  }, [names, q, active, watched]);
  const page = shown.slice(0, depth);

  const chosen = names.find((row) => row.mint === pick)
    ?? (pick
      ? { symbol: pick.length >= 32 ? pick.slice(0, 4) : pick, name: pick.length >= 32 ? pick.slice(0, 4) : pick, mint: pick, price: 0, change: 0, book: "Crypto" }
      : null);
  const market = order === "market" || order === "twap";

  function openMarket(id: BookId) {
    setActive(id);
    setOpen((cur) => {
      const next = cur.includes(id) ? cur : [...cur, id];
      window.localStorage.setItem(CABS, JSON.stringify(next));
      return next;
    });
  }

  function closeMarket(id: BookId) {
    setOpen((cur) => {
      const next = cur.filter((row) => row !== id);
      const kept = next.length ? next : (["PreStocks"] as BookId[]);
      window.localStorage.setItem(CABS, JSON.stringify(kept));
      setActive((on) => (on === id ? kept[kept.length - 1] : on));
      return kept;
    });
  }

  function rails(next: { book?: boolean; box?: boolean }) {
    const book = next.book ?? bookOpen;
    const box = next.box ?? boxOpen;
    if (next.book != null) setBookOpen(book);
    if (next.box != null) setBoxOpen(box);
    window.localStorage.setItem(RAILS, JSON.stringify({ book, box }));
  }

  function toggleWatch(mint: string) {
    setWatch((cur) => {
      const next = cur.includes(mint) ? cur.filter((id) => id !== mint) : [...cur, mint].slice(0, 40);
      window.localStorage.setItem(WATCHLIST, JSON.stringify(next));
      return next;
    });
  }

  function setSize(n: number) {
    const usd = Math.max(0.1, Math.round(n * 100) / 100);
    setBuyUsd(usd);
    setUsdText(usd.toFixed(2));
    setArm(false);
  }

  function nudgeSize(dir: -1 | 1) {
    const step = buyUsd < 5 ? 0.1 : 1;
    setSize(buyUsd + dir * step);
  }

  function pickOrder(id: string) {
    const next = id as OrderId;
    setOrder(next);
    setArm(false);
    if (next.startsWith("buy")) setSide("buy");
    if (next.startsWith("sell")) setSide("sell");
    if (chosen && chosen.price > 0 && !atPrice) setAtPrice(String(chosen.price));
  }

  function keepBracket(sideNow: "buy" | "sell", signature: string) {
    const stop = Number(sl);
    const take = Number(tp);
    if (!(stop > 0 || take > 0) || !chosen?.mint) return;
    const row: Bracket = {
      id: signature || `${Date.now()}`,
      mint: chosen.mint,
      symbol: chosen.symbol,
      side: sideNow,
      sl: stop > 0 ? stop : 0,
      tp: take > 0 ? take : 0,
      usd: Number(usdText) || 0,
      at: Date.now(),
    };
    setBrackets((cur) => {
      const next = [row, ...cur.filter((item) => !(item.mint === row.mint && item.side === row.side))].slice(0, 24);
      writeBrackets(next);
      return next;
    });
  }

  function dropBracket(id: string) {
    setBrackets((cur) => {
      const next = cur.filter((row) => row.id !== id);
      writeBrackets(next);
      return next;
    });
  }

  async function send(next?: "buy" | "sell") {
    const sideNow = next ?? side;
    if (next) {
      setSide(next);
      setFlash(next);
    }
    if (!chosen?.mint) {
      toast.error("Pick a symbol first.");
      return;
    }
    const heldDesk = frozenWhy();
    if (heldDesk) {
      toast.error(heldDesk);
      return;
    }
    if (isMark(chosen.book) || (isQuote(chosen.book) && chosen.book !== "Forecast")) {
      if (chosen.book === "JupPerps") {
        window.location.assign("/invest?desk=perps");
        return;
      }
      if (chosen.href) window.open(chosen.href, "_blank", "noopener,noreferrer");
      else toast.error("That market does not sign on this ticket.");
      return;
    }
    if (chosen.book === "Forecast") {
      const usd = Number(usdText);
      if (!(usd >= 0.1)) {
        toast.error("A trade is at least $0.10.");
        return;
      }
      setBuying(true);
      toast.message(sideNow === "sell" ? "Opening the wallet to sell…" : "Opening the wallet to buy…");
      try {
        await ensurePasskey(usd);
        const who = signingAddress() || owner || (await connectPhantom());
        const done = await signPrediction({
          owner: who,
          marketId: chosen.mint.slice(4),
          isYes: sideNow === "buy",
          usd,
          mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        });
        toast.success(`Signed. ${done.signature.slice(0, 8)}…`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "The forecast did not send.");
      } finally {
        setBuying(false);
        setArm(false);
        setFlash("");
      }
      return;
    }
    if (chosen.mint.length < 32) {
      toast.error("That name is not a Solana mint yet. The ticket did not sign.");
      return;
    }
    const total = Number(usdText);
    const usd = order === "twap" ? Math.round((total / Math.max(2, slices)) * 100) / 100 : total;
    if (!(usd >= 0.1)) {
      toast.error(order === "twap" ? "Each TWAP slice is at least $0.10. Raise the size or use fewer slices." : "A trade is at least $0.10.");
      return;
    }
    setBuying(true);
    toast.message(sideNow === "sell" ? "Opening the wallet to sell…" : "Opening the wallet to buy…");
    try {
      await ensurePasskey(total);
      const who = signingAddress() || owner || (await connectPhantom());
      if (!owner) {
        const lead = leadWallet();
        const linked = wallet.linkChain(who, leadName(), lead === "phantom" ? "phantom" : "solana");
        if (!linked.ok && linked.error !== "Already linked.") throw new Error(linked.error || "Could not keep the address.");
      }
      const house = launched().find((row) => row.mint === chosen.mint);
      if (house && (house.kind === "solo" || house.kind === "sol" || house.kind === "usdc" || house.market === "curve" || house.market === "pool")) {
        if (order !== "market") throw new Error("This coin trades on the curve or the pool it launched with. Buy and sell it by market.");
        if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("That market needs the network. Nothing was signed.");
        const { tradeHouse } = await import("@/lib/launch-market");
        const sig = await tradeHouse({ owner: who, house, side: sideNow, usd, price: chosen.price });
        keepBracket(sideNow, sig);
        toast.success(`${sideNow === "buy" ? "Bought" : "Sold"} ${chosen.symbol} on its ${house.kind === "usdc" ? "pool" : "curve"}. ${sig.slice(0, 8)}…`);
        return;
      }
      const resting = order === "buy-limit" || order === "sell-limit" || order === "buy-stop" || order === "sell-stop";
      if (resting) {
        const px = Number(atPrice) || chosen.price;
        if (!(px > 0)) throw new Error("Type the price this order rests at.");
        const decimals = await mintDecimals(chosen.mint);
        const tokens = BigInt(Math.max(1, Math.floor((usd / px) * 10 ** decimals)));
        const usdc = String(Math.round(usd * 1_000_000));
        const placed = await placeLimit(
          sideNow === "buy"
            ? { maker: who, inputMint: USDC, outputMint: chosen.mint, makingAmount: usdc, takingAmount: tokens.toString() }
            : { maker: who, inputMint: chosen.mint, outputMint: USDC, makingAmount: tokens.toString(), takingAmount: usdc },
        );
        toast.success(`${chosen.symbol} is resting at ${px}. ${placed.signature.slice(0, 8)}… Jupiter fills it. This wallet is not asked again.`);
        return;
      }
      if (order === "twap") {
        const totalUsd = Number(usdText);
        const n = Math.max(2, slices);
        if (!(totalUsd / n >= 0.1)) throw new Error("Each TWAP slice is at least $0.10. Raise the size or use fewer slices.");
        const decimals = sideNow === "sell" ? await mintDecimals(chosen.mint) : 6;
        const inAmount = sideNow === "buy"
          ? String(Math.round(totalUsd * 1_000_000))
          : String(Math.max(1, Math.floor((totalUsd / Math.max(chosen.price, 0.000001)) * 10 ** decimals)));
        const placed = await placeTwap({
          user: who,
          inputMint: sideNow === "buy" ? USDC : chosen.mint,
          outputMint: sideNow === "buy" ? chosen.mint : USDC,
          inAmount,
          numberOfOrders: n,
          interval: Math.max(60, Math.round((spanMin * 60) / n)),
        });
        const row = { id: placed.signature, symbol: chosen.symbol, slices: n };
        const next = [row, ...twaps].slice(0, 12);
        window.localStorage.setItem("senda.twap.v1", JSON.stringify(next));
        setTwaps(next);
        toast.success(`${chosen.symbol} TWAP is open. ${n} slices. Jupiter runs them. ${placed.signature.slice(0, 8)}…`);
        return;
      }
      if (order === "market") {
        const picked = readTradeSeats();
        if (picked.length > 1) {
          const plan = planLegs(total, picked);
          if (!plan.ok) throw new Error(plan.why);
          if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("A split needs the network. Nothing was signed.");
          let previous = "";
          let signed = 0;
          for (const leg of plan.legs) {
            const ask = nextAsk(signingAddress() || liveSolAddress(), leg, previous);
            if (ask === "switch") {
              toast.error(`Switch to ${leg.name}. ${signed} signed. The rest were not asked.`);
              return;
            }
            if (ask === "open") {
              if (!leg.walletId) throw new Error(`${leg.name} has no wallet to open. The rest were not asked.`);
              const got = await connectWallet(leg.walletId as WalletId);
              if (got.address !== leg.address) {
                toast.error(`${got.label} opened a different account. ${signed} signed. The rest were not asked.`);
                return;
              }
            }
            if (leg.walletId) rememberWallet(leg.walletId as WalletId);
            previous = leg.walletId || previous;
            await runPrestock({ owner: leg.address, mint: chosen.mint, side: sideNow, usd: leg.usd, price: chosen.price, symbol: chosen.symbol });
            signed += 1;
          }
          toast.success(`${signed} wallets signed ${chosen.symbol}. One at a time.`);
          keepBracket(sideNow, `${chosen.symbol}-${signed}`);
          return;
        }
      }
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const heldTrade = holdTrade({
          kind: "spot",
          mint: chosen.mint,
          symbol: chosen.symbol,
          side: sideNow,
          usd,
          sol: 0,
          pool: "auto",
          price: chosen.price,
          decimals: 6,
        });
        if ("error" in heldTrade) throw new Error(heldTrade.error);
        toast.success(`${chosen.symbol} is held on this phone. It signs when the network is back.`);
        return;
      }
      const mission = missions.find((row) => row.id === actor);
      let intentId = "";
      if (mission) {
        const token = readHarnessToken(who);
        if (!token) throw new Error("No harness on this phone. Trade with this wallet, or open a mission under Agents.");
        const queued = await harness(token, "queue_trade", {
          missionId: mission.id,
          symbol: chosen.symbol,
          usd,
          side: sideNow,
          model: "terminal",
          why: "Trading terminal",
        });
        intentId = String(queued.id || "");
      }
      const done = await runPrestock({ owner: who, mint: chosen.mint, side: sideNow, usd, price: chosen.price }).catch(async (err: unknown) => {
        if (intentId) {
          const token = readHarnessToken(who);
          if (token) await harness(token, "release", { id: intentId }).catch(() => undefined);
        }
        throw err;
      });
      if (intentId) {
        const token = readHarnessToken(who);
        if (token) await harness(token, "mark_signed", { id: intentId, signature: done.signature, signer: who });
      }
      keepBracket(sideNow, done.signature);
      const watched = Number(sl) > 0 || Number(tp) > 0;
      toast.success(`${sideNow === "buy" ? "Bought" : "Sold"} ${chosen.symbol}. ${done.signature.slice(0, 8)}…${watched ? " Stop and take profit are watching this phone." : ""}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The order did not send.");
    } finally {
      setBuying(false);
      setArm(false);
      setFlash("");
    }
  }

  const last = chosen?.price || 0;
  const symbolOptions = (shown.length ? shown : names).slice(0, 40).map((row) => ({ id: row.mint, label: `${row.symbol}  ${row.price > 0 ? px(row.price) : "—"}` }));
  const whoOptions = [
    { id: "wallet", label: "This wallet" },
    ...missions.map((row) => ({ id: row.id, label: `${row.strategyId} · $${row.leftToday.toFixed(2)} left` })),
  ];

  return (
    <section className="flex min-h-[70vh] flex-col bg-[#0c0f16] lg:min-h-0 lg:flex-row">
      <div className={cn("order-3 overflow-hidden border-b border-white/10 transition-[width] duration-200 ease-out lg:order-1 lg:shrink-0 lg:border-r lg:border-b-0", bookOpen ? "lg:w-[260px]" : "lg:w-11")}>
        <div className={cn("flex items-center gap-2 p-2", !bookOpen && "lg:flex-col lg:px-1")}>
          <button
            type="button"
            onClick={() => rails({ book: !bookOpen })}
            aria-label={bookOpen ? "Collapse markets" : "Open markets"}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-white/50 hover:bg-white/5 hover:text-white"
          >
            <PanelLeft className="size-4" />
          </button>
          {bookOpen ? (
            <div className="min-w-0 flex-1 space-y-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Type a name"
                aria-label="Search every market"
                className="h-11 w-full rounded-full border border-[#3d4354] bg-[#131722] px-3 text-[13px] text-[#d1d4dc] outline-none"
              />
              <Drop label="Open a market" value={active} options={MARKETS.map((row) => ({ id: row.id, label: open.includes(row.id) ? `${row.label} · open` : row.label }))} onChange={(id) => openMarket(id as BookId)} />
            </div>
          ) : (
            <button type="button" onClick={() => rails({ book: true })} className="min-h-8 px-2 text-[11px] font-semibold text-white/50 lg:px-0 lg:[writing-mode:vertical-rl]">
              Markets
            </button>
          )}
        </div>
        {bookOpen ? (
          <div className="max-h-72 overflow-auto lg:max-h-[70vh]">
            {q.trim() ? (
              <ul>
                {names.filter((row) => row.mint && `${row.symbol} ${row.name} ${row.book}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 40).map((row) => (
                  <li key={row.mint}>
                    <button type="button" onClick={() => { setPick(row.mint); setArm(false); }} className={cn("flex min-h-11 w-full items-center justify-between gap-2 px-3 text-left", chosen?.mint === row.mint && "glass-dark")}>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{row.symbol}</span>
                        <span className="block truncate text-[11px] text-white/40">{row.book} · {row.name}</span>
                      </span>
                      <span className="font-mono text-sm tabular-nums">{row.price > 0 ? formatUsd(row.price) : "—"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : open.map((id) => {
              const label = MARKETS.find((row) => row.id === id)?.label || id;
              const rows = names.filter((row) => row.mint && inBook(row, id, watched) && (!q.trim() || `${row.symbol} ${row.name}`.toLowerCase().includes(q.trim().toLowerCase())));
              const on = id === active;
              return (
                <div key={id} className="border-t border-white/10">
                  <div className="flex items-center">
                    <button type="button" onClick={() => setActive(id)} className={cn("flex min-h-10 min-w-0 flex-1 items-center justify-between px-3 text-left text-xs font-semibold", on && "text-white")}>
                      <span>{label}</span>
                      <span className="font-mono text-[11px] text-white/40">{rows.length}</span>
                    </button>
                    {open.length > 1 ? (
                      <button type="button" onClick={() => closeMarket(id)} aria-label={`Close ${label}`} className="min-h-10 px-3 text-xs text-white/40">Close</button>
                    ) : null}
                  </div>
                  {on ? (
                    <ul>
                      {rows.length === 0 ? <li className="px-3 py-4 text-xs text-white/45">{id === "Watch" ? "Star a name. The watch list does not trade." : id === "Held" ? "Nothing in this wallet yet." : "This market has not priced yet."}</li> : null}
                      {rows.slice(0, on ? depth : 0).map((row) => (
                        <li key={row.mint}>
                          <div className={cn("grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-2", chosen?.mint === row.mint && "glass-dark")}>
                            <button type="button" aria-label={watched.has(row.mint) ? `Remove ${row.symbol} from the watch list` : `Watch ${row.symbol}`} onClick={() => toggleWatch(row.mint)} className={cn("min-h-11 w-8 text-sm", watched.has(row.mint) ? "text-accent" : "text-white/25")}>
                              {watched.has(row.mint) ? "●" : "○"}
                            </button>
                            <button type="button" onClick={() => { setPick(row.mint); setArm(false); }} className="flex min-h-11 min-w-0 items-center justify-between gap-2 py-2 text-left">
                              <span className="flex min-w-0 items-center gap-2">
                                <MarkFace symbol={row.symbol} mint={isQuote(row.book) || isMark(row.book) ? "" : row.mint} size={32} />
                                <span className="min-w-0">
                                  <span className="block text-sm font-semibold">{row.symbol}</span>
                                  <span className="block truncate text-[11px] text-white/40">{row.name}</span>
                                </span>
                              </span>
                              <span className="text-right">
                                <span className="block font-mono text-sm tabular-nums">{isQuote(row.book) ? (row.price > 0 ? `${Math.round(row.price * 100)}¢` : "—") : row.price > 0 ? formatUsd(row.price) : "—"}</span>
                                <span className={cn("block font-mono text-[11px] tabular-nums", row.change < 0 ? "text-down" : row.change > 0 ? "text-accent" : "text-white/30")}>
                                  {isQuote(row.book) ? (row.change ? `${row.change > 0 ? "+" : ""}${(row.change * 100).toFixed(1)}¢` : "") : row.change ? `${row.change >= 0 ? "+" : ""}${row.change.toFixed(1)}%` : ""}
                                </span>
                              </span>
                            </button>
                          </div>
                        </li>
                      ))}
                      {on && rows.length > depth ? (
                        <li>
                          <button type="button" onClick={() => setDepth((n) => n + 200)} className="min-h-11 w-full px-3 text-left text-xs font-semibold text-white/60">
                            More · {rows.length - depth} still in this book
                          </button>
                        </li>
                      ) : null}
                    </ul>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="order-1 min-w-0 flex-1 border-b border-white/10 lg:order-2 lg:border-b-0">
        <div className="relative flex items-end justify-between gap-3 px-3 pt-2 lg:pt-1">
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && found[0]) chooseName(found[0]);
                  if (e.key === "Escape") setEditing(false);
                }}
                placeholder="Type a name"
                aria-label="Market"
                className="w-full bg-transparent font-display text-2xl tracking-tight outline-none placeholder:text-white/25 lg:text-4xl"
              />
            ) : (
              <button type="button" onClick={() => { setTyped(chosen?.symbol || ""); setEditing(true); }} className="font-display text-2xl tracking-tight lg:text-4xl">
                {chosen?.symbol || "Type a name"}
              </button>
            )}
            <p className="mt-1 text-xs text-white/40">{editing ? "Any name. The chart follows it." : chosen ? `${chosen.book} · ${chosen.name}` : "Trading terminal"}</p>
            {editing && found.length ? (
              <ul className="absolute top-full left-3 z-30 mt-1 max-h-64 w-[min(100%,22rem)] overflow-auto rounded-2xl border border-white/10 bg-[#12151c] py-1">
                {found.map((row) => (
                  <li key={row.mint}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => chooseName(row)} className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{row.symbol}</span>
                        <span className="block truncate text-[11px] text-white/40">{row.name}</span>
                      </span>
                      <span className="font-mono text-xs tabular-nums">{row.price > 0 ? formatUsd(row.price) : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl tabular-nums lg:text-3xl">{last > 0 ? formatUsd(last) : "—"}</p>
            <p className={cn("font-mono text-sm tabular-nums", (chosen?.change ?? 0) < 0 ? "text-down" : "text-accent")}>
              {chosen ? `${chosen.change >= 0 ? "+" : ""}${chosen.change.toFixed(2)}%` : ""}
            </p>
          </div>
        </div>
        <div className="px-0 pt-1 lg:px-1 lg:pt-2">
          {chosen && isMark(chosen.book) ? (
            <div className="flex h-[min(46dvh,380px)] flex-col justify-end bg-[#0c0f16] p-6 lg:h-[calc(100dvh-8.5rem)]">
              <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">{chosen.book === "JupPerps" ? "Jupiter perps · Solana" : chosen.book === "Pacifica" ? "Pacifica · Solana" : chosen.book === "Phoenix" ? "Phoenix · Solana" : chosen.book === "Hyperliquid" ? "Hyperliquid" : chosen.book === "Okx" ? "OKX swap" : "dYdX"}</p>
              <h2 className="mt-2 max-w-xl text-3xl leading-tight">{chosen.name}</h2>
              <p className="mt-4 font-mono text-5xl tabular-nums">{chosen.price > 0 ? formatUsd(chosen.price) : "—"}</p>
              <p className="mt-2 max-w-md text-sm text-white/50">
                {chosen.book === "JupPerps"
                  ? "This is the Solana perp. The perps desk builds the order and this wallet signs it. This ticket does not."
                  : chosen.book === "Pacifica" || chosen.book === "Phoenix"
                    ? "On-chain order book on Solana. Their program signs the position. This ticket does not."
                    : chosen.book === "Hyperliquid"
                    ? "Their mark. An Ethereum wallet signs on Hyperliquid. This Solana ticket does not."
                    : "Their perpetual. This wallet does not sign it."}
              </p>
            </div>
          ) : chosen && isQuote(chosen.book) ? (
            <div className="flex h-[min(46dvh,380px)] flex-col justify-end bg-[#0c0f16] p-6 lg:h-[calc(100dvh-8.5rem)]">
              <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">{chosen.book === "Forecast" ? "Jupiter · Solana" : chosen.book === "Manifold" ? "Play money" : chosen.book === "Limitless" ? "Base" : chosen.book}</p>
              <h2 className="mt-2 max-w-xl text-3xl leading-tight">{chosen.name}</h2>
              <p className="mt-4 font-mono text-5xl tabular-nums">{chosen.price > 0 ? `${Math.round(chosen.price * 100)}¢` : "—"}</p>
              <p className="mt-2 max-w-md text-sm text-white/50">
                {chosen.book === "Forecast"
                  ? "Jupiter builds the yes or no order. This wallet signs it. Buy is yes. Sell is no."
                  : chosen.book === "Manifold"
                    ? "Mana, not dollars. The bet stays on Manifold."
                    : chosen.book === "Limitless"
                      ? "This market is on Base. A Solana wallet cannot sign it."
                      : "Their book. This wallet does not sign it, and Senda does not hold the position."}
              </p>
            </div>
          ) : chosen?.mint ? (
            <>
              <PrintChart mint={chosen.mint} symbol={chosen.symbol} source="tv" className="h-[min(52dvh,480px)]" onSeek={() => { setTyped(chosen.symbol || ""); setEditing(true); }} />
              {chosen.book === "Stables" || chosen.book === "FX" ? <PegLadder mint={chosen.mint} /> : null}
            </>
          ) : null}
        </div>
      </div>

      <div className={cn("order-2 flex min-h-0 flex-col overflow-hidden transition-[width] duration-200 ease-out lg:order-3 lg:shrink-0 lg:border-l lg:border-white/10", boxOpen ? "lg:w-[300px]" : "lg:w-11")}>
        <div className={cn("flex items-center gap-2 border-b border-[#2a2e39] bg-[#1e222d] p-1.5", !boxOpen && "lg:flex-col")}>
          <button type="button" onClick={() => rails({ box: !boxOpen })} aria-label={boxOpen ? "Collapse the trading box" : "Open the trading box"} className="grid size-8 shrink-0 place-items-center text-[#787b86] hover:text-white">
            <PanelRight className="size-4" />
          </button>
          {boxOpen ? <p className="text-[12px] font-semibold text-[#d1d4dc]">Order</p> : (
            <button type="button" onClick={() => rails({ box: true })} className="min-h-8 px-2 text-[11px] font-semibold text-white/50 lg:[writing-mode:vertical-rl]">Box</button>
          )}
          {boxOpen ? <span className="ml-auto font-mono text-[10px] text-[#787b86]">{owner ? `USDC ${usdc.toFixed(2)}` : "Not connected"}</span> : null}
        </div>
        {boxOpen ? (
          <div className="relative z-10 bg-[#131722] p-2 text-[#d1d4dc]">
            <Row k="Symbol">
              <Drop label="Symbol" value={chosen?.mint || ""} options={symbolOptions.length ? symbolOptions : [{ id: pick, label: chosen?.symbol || "Symbol" }]} onChange={(id) => { setPick(id); setArm(false); }} />
            </Row>
            <Row k="Type">
              <Drop label="Type" value={order} options={ORDERS.map((row) => ({ id: row.id, label: row.label }))} onChange={pickOrder} />
            </Row>
            <Row k="Volume">
              <div className="flex h-7 flex-1 border border-[#3d4354] bg-[#131722]">
                <button type="button" aria-label="Smaller size" onClick={() => nudgeSize(-1)} className="w-7 text-[#787b86] hover:text-white">−</button>
                <input
                  value={usdText}
                  inputMode="decimal"
                  aria-label="Volume in USDC"
                  onChange={(e) => { setUsdText(e.target.value.replace(/[^0-9.]/g, "")); setArm(false); }}
                  onBlur={() => { const n = Number(usdText); if (n >= 0.1) setSize(n); else setSize(0.1); }}
                  className="w-full bg-transparent text-center font-mono text-[12px] outline-none"
                />
                <button type="button" aria-label="Larger size" onClick={() => nudgeSize(1)} className="w-7 text-[#787b86] hover:text-white">+</button>
              </div>
            </Row>
            <p className="-mt-1 mb-1 pl-[92px] text-[10px] text-[#787b86]">USDC. $0.10 and up.</p>
            {order === "twap" ? (
              <div className="mb-2 pl-[92px]">
                <p className="text-[10px] text-[#787b86]">How long the order runs. Each slice is signed here. It is not a keeper.</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {([[5, "5m"], [30, "30m"], [240, "4h"], [1440, "1d"], [10080, "7d"]] as const).map(([min, label]) => (
                    <button key={min} type="button" onClick={() => setSpanMin(min)} className={cn("h-7 rounded-full px-2 text-[11px] font-semibold", spanMin === min ? "bg-[#7c6cf0] text-white" : "bg-[#2a2e39] text-[#d1d4dc]")}>{label}</button>
                  ))}
                </div>
                <label className="mt-1 flex items-center gap-2 text-[11px] text-[#787b86]">
                  Slices
                  <input value={slices} onChange={(e) => setSlices(Math.min(24, Math.max(2, Number(e.target.value.replace(/\D/g, "")) || 2)))} inputMode="numeric" className="h-7 w-14 border border-[#3d4354] bg-[#131722] px-2 font-mono text-[12px] text-white outline-none" />
                </label>
              </div>
            ) : null}
            {market ? null : (
              <Row k="Price">
                <input value={atPrice} aria-label="Pending price" onChange={(e) => setAtPrice(e.target.value.replace(/[^0-9.]/g, ""))} className="h-7 flex-1 border border-[#3d4354] bg-[#131722] px-2 font-mono text-[12px] outline-none" />
              </Row>
            )}
            <Row k="Stop Loss">
              <input value={sl} aria-label="Stop loss" onChange={(e) => setSl(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="price" className="h-7 flex-1 border border-[#3d4354] bg-[#131722] px-2 font-mono text-[12px] outline-none placeholder:text-[#4b5163]" />
            </Row>
            <Row k="Take Profit">
              <input value={tp} aria-label="Take profit" onChange={(e) => setTp(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="price" className="h-7 flex-1 border border-[#3d4354] bg-[#131722] px-2 font-mono text-[12px] outline-none placeholder:text-[#4b5163]" />
            </Row>
            <Row k="Who">
              <Drop label="Who" value={actor} options={whoOptions} onChange={(id) => { setActor(id); setArm(false); }} />
            </Row>
            {chosen && (isMark(chosen.book) || isQuote(chosen.book)) ? (
              <RiskStrip
                symbol={chosen.symbol}
                book={chosen.book}
                price={chosen.price}
                side={side}
                spend={buyUsd}
                quote={isQuote(chosen.book)}
                depth={
                  chosen.book === "Predict" && chosen.depthId
                    ? { venue: "poly", id: chosen.depthId }
                    : chosen.book === "Kalshi"
                      ? { venue: "kalshi", id: chosen.mint.slice("kalshi:".length) }
                      : null
                }
                rows={names.map((row) => ({ symbol: row.symbol, book: row.book, price: row.price }))}
              />
            ) : null}

            <div className={cn("mt-2 grid grid-cols-[1fr_auto_1fr] items-stretch gap-1", buying && "senda-ticket")}>
              <button type="button" disabled={buying} onClick={() => void send("sell")} className={cn("flex flex-col items-center justify-center py-2 disabled:opacity-50", flash === "sell" && "senda-ask", side === "sell" ? "bg-[#f23645] text-white" : "bg-[#3a1d22] text-[#f23645]")}>
                <span className="text-[11px] tracking-wide">SELL</span>
                <span className="font-mono text-[18px] leading-none tabular-nums">{px(last)}</span>
                <span className="text-[10px] opacity-80">{buying && side === "sell" ? "Signing" : market ? "by market" : "at price"}</span>
              </button>
              <div className="flex items-center px-1 text-[10px] text-[#787b86]">last</div>
              <button type="button" disabled={buying} onClick={() => void send("buy")} className={cn("flex flex-col items-center justify-center py-2 disabled:opacity-50", flash === "buy" && "senda-bid", side === "buy" ? "bg-[#2962ff] text-white" : "bg-[#17233a] text-[#5b8def]")}>
                <span className="text-[11px] tracking-wide">BUY</span>
                <span className="font-mono text-[18px] leading-none tabular-nums">{px(last)}</span>
                <span className="text-[10px] opacity-80">{buying && side === "buy" ? "Signing" : market ? "by market" : "at price"}</span>
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1">
              {(["off", "on"] as const).map((id) => {
                const plan = priorityPlan(id);
                const on = priority === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPriorityId(id);
                      setPriority(id);
                    }}
                    className={cn("h-8 rounded-full text-[11px] font-semibold", on ? "bg-[#c6a36a] text-[#101210]" : "bg-[#2a2e39] text-[#d1d4dc]")}
                  >
                    {id === "off" ? `Priority off · ${plan.sol}` : `Priority on · ${plan.sol}`}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 font-mono text-[10px] leading-snug text-[#c6a36a]">
              {priority === "off"
                ? "Senda’s router writes this. Off is 0.000045 SOL. The venue builds the swap and does not set the fee. Senda takes $0."
                : "Senda’s router writes this. On is 0.000165 SOL when Senda’s 0.00004 fits. If the fee wallet cannot take SOL, you pay 0.000125 to the chain and Senda takes no extra SOL. A market buy is still 0.10%."}
            </p>
            <p className="mt-2 text-[10px] leading-snug text-[#787b86]">
              {order === "twap"
                ? `One signature opens the TWAP. Jupiter runs the slices. This wallet is not asked again. A market buy is 0.10%. A sell to USDC is free. Jupiter's time order has no partner-fee field, so this signature does not add one.`
                : market
                ? "One print. Jupiter, Ultra, Raydium, and DFlow are asked. The wallet signs the quote that returns the most. A market buy is 0.10%. A sell to USDC is free. Stop and take profit stay on this phone. A hit asks you to close. That close is free. They are not a pool order."
                : "Buy limit, sell limit, buy stop, and sell stop rest on Jupiter at the price in the box, until the expiry if one is set. A resting buy is 0.05% when the fill pays USDC. A token limit cannot pay the USDC fee account, so it rests without that cut. A sell to USDC is free. The wallet signs that order. This page does not invent a fill."}
              {actor === "wallet" ? " This wallet signs." : " The mission queues, then this wallet signs. The aim returns if you refuse."}
            </p>
            {brackets.filter((row) => !chosen || row.mint === chosen.mint).length ? (
              <ul className="mt-2 space-y-1">
                {brackets.filter((row) => !chosen || row.mint === chosen.mint).map((row) => {
                  const hit = bracketHit(row, last);
                  return (
                    <li key={row.id} className="rounded-lg border border-[#3d4354] bg-[#131722] px-2 py-1.5 text-[11px]">
                      <p>
                        {row.symbol} {row.side} · stop {row.sl > 0 ? row.sl : "—"} · take {row.tp > 0 ? row.tp : "—"}
                      </p>
                      <p className="mt-0.5 text-[#787b86]">{hit === "stop" ? "Stop is hit. Close it from here. The pool is not holding this." : hit === "take" ? "Take profit is hit. Close it from here." : "Watching this phone. It is not a pool order."}</p>
                      <div className="mt-1 flex gap-2">
                        <button type="button" disabled={buying} onClick={() => void send(row.side === "buy" ? "sell" : "buy")} className="h-7 rounded-full bg-[#2962ff] px-2 text-[11px] font-semibold text-white disabled:opacity-40">
                          {hit ? "Close now" : "Close"}
                        </button>
                        <button type="button" onClick={() => dropBracket(row.id)} className="h-7 rounded-full bg-[#2a2e39] px-2 text-[11px] text-[#d1d4dc]">Remove</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <button
              type="button"
              disabled={buying || !chosen}
              onClick={() => {
                if (chosen?.book === "JupPerps" || (chosen && (isMark(chosen.book) || (isQuote(chosen.book) && chosen.book !== "Forecast")))) {
                  void send();
                  return;
                }
                void send();
              }}
              className={cn("mt-2 h-9 w-full text-[13px] font-semibold disabled:opacity-40", side === "sell" ? "bg-[#f23645] text-white" : "bg-[#2962ff] text-white")}
            >
              {chosen && isMark(chosen.book)
                ? chosen.book === "JupPerps"
                  ? "Open the Solana perp"
                  : `Open on ${chosen.book === "Okx" ? "OKX" : chosen.book === "Dydx" ? "dYdX" : chosen.book === "Pacifica" ? "Pacifica" : chosen.book === "Phoenix" ? "Phoenix" : "Hyperliquid"}`
                : chosen && isQuote(chosen.book) && chosen.book !== "Forecast"
                ? `Open on ${chosen.book}`
                : chosen?.book === "Forecast"
                  ? buying
                    ? "Waiting for the wallet…"
                    : arm
                      ? `Sign ${side === "sell" ? "no" : "yes"} · $${usdText}`
                      : `${side === "sell" ? "No" : "Yes"} on Forecast`
                  : buying
                    ? "Waiting for the wallet…"
                    : !market
                      ? `${side === "sell" ? "Sell" : "Buy"} ${chosen?.symbol ?? ""} at price`
                      : arm && chosen
                        ? order === "twap" ? `Sign the TWAP` : `Sign ${side} ${usdText} ${chosen.symbol}`
                        : chosen
                          ? order === "twap" ? `TWAP ${chosen.symbol}` : readTradeSeats().length > 1 ? `${side === "sell" ? "Sell" : "Buy"} ${chosen.symbol} · ${readTradeSeats().length} wallets` : `${side === "sell" ? "Sell" : "Buy"} ${chosen.symbol} by market`
                          : "Pick a symbol"}
            </button>
            {twaps.length ? (
              <ul className="mt-2 space-y-1">
                {twaps.map((row) => (
                  <li key={row.id} className="flex items-center justify-between rounded-lg bg-[#131722] px-2 py-1.5 text-[11px]">
                    <span>{row.symbol} · {row.slices} slices</span>
                    <span>Jupiter runs it</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-2 flex gap-1">
              {(["book", "depth"] as const).map((id) => (
                <button key={id} type="button" onClick={() => setPane(id)} className={cn("h-7 px-2 text-[11px]", pane === id ? "bg-[#2a2e39] text-white" : "text-[#787b86]")}>
                  {id === "book" ? "Book" : "Depth"}
                </button>
              ))}
            </div>
            <div className="mt-1 max-h-[70dvh] overflow-auto bg-[#131722]">
              {chosen && !isQuote(chosen.book) && !isMark(chosen.book) && chosen.mint && pane === "book" ? <PrintTape mint={chosen.mint} symbol={chosen.symbol} size={buyUsd} /> : null}
              {chosen && !isQuote(chosen.book) && !isMark(chosen.book) && chosen.mint && pane === "depth" ? (
                <DepthScreen
                  mint={chosen.mint}
                  symbol={chosen.symbol}
                  onBuy={() => { setSide("buy"); setOrder("market"); setArm(true); }}
                  onSell={() => { setSide("sell"); setOrder("market"); setArm(true); }}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Row({ k, children }: { k: string; children: ReactNode }) {
  return (
    <label className="mb-1.5 flex items-center gap-2">
      <span className="w-[84px] shrink-0 text-[11px] text-[#787b86]">{k}</span>
      {children}
    </label>
  );
}
