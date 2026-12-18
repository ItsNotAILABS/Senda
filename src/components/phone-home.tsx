import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { ArrowUp, ArrowUpRight, Plus, Send, TrendingUp } from "lucide-react";
import { openArticle } from "@/components/article-sheet";
import { CashWithdraw } from "@/components/cash-withdraw";
import { MarkFace } from "@/components/holding-cards";
import { HoldingSheet } from "@/components/holding-sheet";
import { MarketMap } from "@/components/market-map";
import { WalletMark } from "@/components/wallet-mark";
import type { LiveCoin } from "@/lib/coin-tape";
import { WalletPicker } from "@/components/wallet-picker";
import { openDeposit } from "@/components/fund-sheet";
import { cardSkin, type CardSkin } from "@/lib/card-skin";
import { PrivateCover, useCover } from "@/components/private-cover";
import { listFills } from "@/lib/account-book";
import { loadHoldTape, type HoldMove } from "@/lib/hold-tape";
import { DeskAccounts } from "@/components/desk-accounts";
import { buildPicture, priceBag, type Picture } from "@/lib/money-picture";
import { liveSolAddress, phantomAccounts, pickOwner, readChain } from "@/lib/phantom";
import { chooseAccount, chosenAccount, injectedSeat, liveSeats, liveStamp, watchAccount } from "@/lib/wallets";
import { keepPrivateHolds } from "@/lib/privacy";
import { loadMarks, type TokenMark } from "@/lib/token-mark";
import { loadPulse, UNIVERSE, type TapeRow } from "@/lib/universe";
import { getEquityBook } from "@/lib/equities";
import { geckoMajors } from "@/lib/gecko";
import { loadHeadlines, type Headline } from "@/lib/headlines";
import { loadMovers, type Mover } from "@/lib/jup-tape";
import { readEvmWallet } from "@/lib/lifi";
import { EVM_MARKETS } from "@/lib/trade-book.mjs";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

type Book = "watch" | "crypto" | "stocks" | "pre" | "yours" | "evm";

const WATCH = ["SOL", "BTC", "ETH", "JUP", "AAPLx", "NVDAx", "TSLAx", "SPYx", "QQQx", "SPACEX", "OPENAI", "ANTHROPIC", "XAI"];
const PINNED = UNIVERSE.filter((name) => WATCH.includes(name.symbol));
const BOOKS: { id: Book; label: string }[] = [
  { id: "watch", label: "Watchlist" },
  { id: "crypto", label: "Crypto" },
  { id: "stocks", label: "Stocks" },
  { id: "pre", label: "Pre-IPO" },
  { id: "yours", label: "Positions" },
  { id: "evm", label: "EVM" },
];

const TAPE_KEY = "senda.home.tape";
let keptTape: TapeRow[] = [];

const MAJOR_CG = [
  { symbol: "SOL", id: "solana" },
  { symbol: "BTC", id: "bitcoin" },
  { symbol: "ETH", id: "ethereum" },
] as const;

const EVM_CG: Record<string, string> = {
  ETH: "ethereum",
  BTC: "bitcoin",
  LINK: "chainlink",
  UNI: "uniswap",
  AAVE: "aave",
  ARB: "arbitrum",
  OP: "optimism",
  BNB: "binancecoin",
  AVAX: "avalanche-2",
  PEPE: "pepe",
  SHIB: "shiba-inu",
  LDO: "lido-dao",
  ONDO: "ondo-finance",
  ENA: "ethena",
  CRV: "curve-dao-token",
  AERO: "aerodrome-finance",
  DEGEN: "degen-base",
  cbBTC: "coinbase-wrapped-btc",
  VIRTUAL: "virtual-protocol",
  GMX: "gmx",
  PENDLE: "pendle",
  CAKE: "pancakeswap-token",
  POL: "polygon-ecosystem-token",
};

type EvmRow = { tape: string; symbol: string; name: string; chain: string; price: number };

let keptEvm: EvmRow[] = [];

function readKept(): TapeRow[] {
  if (keptTape.length) return keptTape;
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(sessionStorage.getItem(TAPE_KEY) || "[]") as TapeRow[];
    keptTape = Array.isArray(parsed) ? parsed.filter((row) => row?.mint && row.price > 0) : [];
  } catch {
    keptTape = [];
  }
  return keptTape;
}

function keepTape(next: TapeRow[]): TapeRow[] {
  if (!next.length) return readKept();
  const map = new Map(readKept().map((row) => [row.mint, row]));
  for (const row of next) {
    if (row.price > 0) map.set(row.mint, row);
  }
  keptTape = [...map.values()];
  try {
    sessionStorage.setItem(TAPE_KEY, JSON.stringify(keptTape));
  } catch {
    /* private mode */
  }
  return keptTape;
}

/** Mobile home. One price pull, one wallet read. No chart, no video, no second desk. */
export function PhoneHome({
  seedTape = [],
  seedTrend = [],
  seedNews = [],
}: {
  seedTape?: TapeRow[];
  seedTrend?: LiveCoin[];
  seedNews?: Headline[];
}) {
  const wallet = useWallet();
  const [seat, setSeat] = useState("");
  const [books, setBooks] = useState<Array<{ address: string; total: number; name: string }>>([]);
  useEffect(() => watchAccount(() => setSeat(chosenAccount())), []);
  const signer = liveSolAddress();
  const seats = phantomAccounts();
  const known = new Set<string>([...wallet.w.links.map((row) => row.address || ""), ...seats, signer].filter((row) => row.length >= 32));
  const picked = seat || chosenAccount();
  const owner = picked && known.has(picked) ? picked : pickOwner(wallet.w.links);
  const [tape, setTape] = useState<TapeRow[]>(() => {
    const kept = readKept();
    return kept.length ? kept : seedTape;
  });
  const [evm, setEvm] = useState<EvmRow[]>(() => keptEvm);
  const [bags, setBags] = useState<Record<string, string>>({});
  const [gasNote, setGasNote] = useState("");
  const [pic, setPic] = useState<Picture | null>(null);
  const [news, setNews] = useState<Headline[]>(seedNews);
  const [movers, setMovers] = useState<{ gain: Mover[]; lose: Mover[] } | null>(null);
  const [marks, setMarks] = useState<Record<string, TokenMark>>({});
  const [moves, setMoves] = useState<Record<string, HoldMove>>({});
  const [book, setBook] = useState<Book>("watch");
  const [xbook, setXbook] = useState<TapeRow[]>([]);
  const [holdNote, setHoldNote] = useState("");
  useEffect(() => {
    let live = true;
    let n = 0;
    const pull = () => {
      n += 1;
      getEquityBook()
        .then((next) => {
          if (!live) return;
          setXbook(
            next.stocks.map((row) => ({
              symbol: row.symbol,
              mint: row.mint,
              group: "listed" as const,
              price: row.price || 0,
              change: row.change || 0,
              liquidity: row.liquidity || 0,
              volume: row.volume || 0,
              mcap: 0,
              icon: "",
            })),
          );
        })
        .catch(() => undefined);
      if (n >= 6) window.clearInterval(id);
    };
    pull();
    const id = window.setInterval(pull, 8_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);
  const [openHold, setOpenHold] = useState<Held | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [cashOut, setCashOut] = useState(false);
  const [skin, setSkin] = useState<CardSkin>("field");
  useEffect(() => {
    const sync = () => setSkin(cardSkin());
    sync();
    window.addEventListener("senda-card-skin", sync);
    return () => window.removeEventListener("senda-card-skin", sync);
  }, []);
  const wrapped = skin === "senda";

  useEffect(() => {
    let live = true;
    const pull = (prices: boolean) => {
      Promise.all([
        prices ? loadPulse().catch(() => null) : Promise.resolve(null),
        owner
          ? readChain(owner).catch((err) => {
              if (live) setHoldNote(err instanceof Error ? err.message : "The wallet did not answer.");
              return null;
            })
          : Promise.resolve(null),
      ]).then(async ([pulse, chain]) => {
        if (!live) return;
        const rows = pulse?.rows || [];
        if (!live) return;
        if (rows.length) setTape(keepTape(rows));
        if (!owner) {
          setPic(null);
          setHoldNote("");
          return;
        }
        if (!chain) return;
        setHoldNote("");
        const paint = (tapeNow: TapeRow[]) =>
          buildPicture({
            owner,
            sol: chain.sol || 0,
            tokens: chain.tokens || [],
            tape: tapeNow,
            cash: 0,
            house: null,
          });
        const first = paint(rows);
        setPic(first);
        const priced = await priceBag((chain.tokens || []).map((token) => token.mint), rows).catch(() => rows);
        if (!live) return;
        const next = paint(priced);
        setPic(next);
        const named = new Map<string, string>();
        const seated = injectedSeat();
        if (seated?.address) named.set(seated.address, seated.name);
        phantomAccounts().forEach((addr, index) => {
          if (!named.has(addr)) named.set(addr, `Phantom ${index + 1}`);
        });
        for (const row of liveSeats()) {
          if (row.id === "phantom" && named.has(row.address)) continue;
          named.set(row.address, row.name);
        }
        for (const row of wallet.w.links) {
          if (!row.address || row.kind === "evm") continue;
          const title = row.kind === "phantom" ? "Phantom" : row.kind === "solflare" ? "Solflare" : row.kind === "backpack" ? "Backpack" : row.label || "Wallet";
          if (!named.has(row.address)) named.set(row.address, title);
        }
        const addrs = [...named.keys()].filter((addr) => addr.length >= 32).slice(0, 6);
        if (!addrs.includes(owner)) addrs.unshift(owner);
        const totals = await Promise.all(
          addrs.map(async (addr) => {
            if (addr === owner) return { address: addr, total: next.total, name: named.get(addr) || "This account" };
            const other = await readChain(addr).catch(() => null);
            if (!other) return { address: addr, total: 0, name: named.get(addr) || "Wallet" };
            const bag = await priceBag((other.tokens || []).map((token) => token.mint), priced).catch(() => priced);
            const shot = buildPicture({ owner: addr, sol: other.sol || 0, tokens: other.tokens || [], tape: bag, cash: 0, house: null });
            return { address: addr, total: shot.total, name: named.get(addr) || "Wallet" };
          }),
        );
        if (live) setBooks(totals);
        keepPrivateHolds(
          [
            { symbol: "USDC", usd: next.usdc },
            { symbol: "Cash", usd: next.phantomCash },
            { symbol: "SOL", usd: next.solUsd },
            ...next.lines.map((line) => ({ symbol: line.symbol, usd: line.usd })),
          ].filter((row) => row.usd > 0),
        );
      });
    };
    pull(seedTape.length === 0);
    const id = window.setInterval(() => pull(true), 8_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [owner, seedTape.length]);

  useEffect(() => {
    let live = true;
    const pull = () => {
      void loadEvmBook()
        .then((rows) => {
          if (live && rows.length) setEvm(rows);
        })
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);

  const evmOwner = wallet.w.links.find((row) => row.kind === "evm")?.address || "";
  useEffect(() => {
    if (!/^0x[a-fA-F0-9]{40}$/.test(evmOwner)) {
      setBags({});
      setGasNote("");
      return;
    }
    let live = true;
    void readEvmWallet({ data: { owner: evmOwner } })
      .then((book) => {
        if (!live) return;
        const next: Record<string, string> = {};
        const heldChains = new Set<string>();
        for (const row of book.rows) {
          const amount = Number(row.raw) / 10 ** row.decimals;
          if (!(amount > 0)) continue;
          heldChains.add(row.chain);
          next[row.tape] = amount >= 1 ? amount.toLocaleString("en-US", { maximumFractionDigits: 4 }) : amount.toPrecision(3);
        }
        const dry = book.gas.filter((row) => row.raw === "0" && heldChains.has(row.chain));
        setBags(next);
        setGasNote(dry.length ? `No ${dry.map((row) => row.symbol).join(" / ")} for gas on ${dry.map((row) => row.chain).join(", ")}.` : "");
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [evmOwner]);

  useEffect(() => {
    let live = true;
    loadHeadlines()
      .then((rows) => {
        if (live && rows.length) setNews(rows.slice(0, 12));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    const pull = () => {
      loadMovers()
        .then((board) => {
          if (live && (board.gain.length || board.lose.length)) setMovers(board);
        })
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 30_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);

  const focus = focusMints(tape, pic);
  const focusKey = focus.join(",");
  useEffect(() => {
    if (!focusKey) return;
    let live = true;
    const mints = focusKey.split(",");
    loadMarks({ data: { mints, lines: false } })
      .then((list) => {
        if (!live) return;
        const next: Record<string, TokenMark> = {};
        for (const row of list) next[row.mint] = row;
        setMarks(next);
      })
      .catch(() => undefined);
    loadHoldTape({ data: { mints } })
      .then((list) => {
        if (!live) return;
        const next: Record<string, HoldMove> = {};
        for (const row of list) next[row.mint] = row;
        setMoves(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [focusKey]);

  const power = (pic?.usdc || 0) + (pic?.phantomCash || 0);
  const day = dayMove(pic, tape);
  const rows = book === "stocks" && xbook.length ? xbook : shown(book, tape, pic);
  const cover = useCover();
  const signs = owner.length >= 32 && owner === signer;
  const combined = books.reduce((sum, row) => sum + row.total, 0);

  return (
    <div className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4">
      <section className={cn("relative overflow-hidden rounded-[28px] border shadow-[0_28px_70px_rgba(0,0,0,0.45)]", wrapped ? "border-[#6ea8ff]/35" : "border-white/15 bg-[#0c0e0c]")}>
        {wrapped ? (
          <>
            <img src="/skins/senda.jpg" alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_30%]" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-black/62 to-[#07090c]/94" />
          </>
        ) : (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
            <div className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-[#1d4ed8]/25 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-10 size-48 rounded-full bg-[#d6ff4a]/8 blur-3xl" />
          </>
        )}
        <div className="relative px-4 pt-4 pb-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] tracking-[0.18em] text-[#c6a36a] uppercase">{owner ? "This wallet" : "Senda"}</p>
        {owner ? (
          <div className="flex items-center gap-2">
            {seats.length > 1 || books.length > 1 ? (
              <span className="text-[11px] text-white/40">{signs ? "Signs" : "Viewing"}</span>
            ) : null}
            <DeskAccounts
              links={wallet.w.links}
              view={owner}
              onView={(addr) => {
                chooseAccount(addr);
                setSeat(addr);
              }}
              onLive={(addr) => {
                const stamp = liveStamp();
                wallet.linkChain(addr, stamp.label, stamp.kind);
              }}
            />
          </div>
        ) : (
          <button type="button" onClick={() => setConnectOpen(true)} className="gloss-yellow flex min-h-10 items-center gap-1 rounded-full px-2 pr-3 text-sm font-semibold">
            <WalletMark id="phantom" size={22} />
            <WalletMark id="solflare" size={22} />
            Connect
          </button>
        )}
      </div>

      <p className="mt-2 font-mono text-[40px] leading-none tracking-tight tabular-nums">
        {cover ? "Hidden" : money(pic?.total || 0)}
      </p>
      <p className="mt-2 flex items-center gap-2 text-[13px] text-white/70">
        <span className="grid size-6 place-items-center rounded-full bg-[#2775ca] text-[12px] font-bold text-white">$</span>
        USDC
      </p>
      <p className="mt-1 text-[12px] text-white/45">
        {cover ? "" : !owner ? "" : signs ? "This account signs. The number is this wallet, not every wallet." : "Viewing. Switch that wallet to this account before it can trade."}
      </p>
      <p className={cn("mt-2 text-[15px] font-medium tabular-nums", !cover && day != null && day < 0 ? "text-[#ff5d73]" : !cover && day != null ? "text-[#c6f56a]" : "text-white/40")}>
        {cover ? "Hidden until this phone opens" : day == null ? (owner ? (holdNote || "Today’s change comes in with the prices") : "Connect to see this wallet") : `${day >= 0 ? "+" : "−"}${money(Math.abs(day))} today`}
      </p>
      {books.length > 1 && !cover ? (
        <div className="mt-3">
          <ul>
            {books.map((row) => (
              <li key={row.address}>
                <button
                  type="button"
                  onClick={() => {
                    chooseAccount(row.address);
                    setSeat(row.address);
                  }}
                  className={cn("flex w-full items-baseline justify-between gap-3 py-1.5 text-left text-[13px]", row.address === owner ? "text-white" : "text-white/50")}
                >
                  <span>{row.name} · {row.address.slice(0, 4)}…{row.address.slice(-4)} · {row.address === signer ? "signs" : "view"}</span>
                  <span className="font-mono tabular-nums">{money(row.total)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-white/35">All wallets {money(combined)}. That is not one signature.</p>
        </div>
      ) : null}
      <PrivateCover askKey />
      {connectOpen && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-end bg-black/55 backdrop-blur-sm" role="dialog" onClick={() => setConnectOpen(false)}>
              <div className="max-h-[82vh] w-full overflow-auto px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" onClick={(event) => event.stopPropagation()}>
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" />
                <WalletPicker onPicked={() => setConnectOpen(false)} />
              </div>
            </div>,
            document.body,
          )
        : null}
      {cashOut && typeof document !== "undefined"
        ? createPortal(<CashWithdraw owner={owner} onClose={() => setCashOut(false)} />, document.body)
        : null}

      <div className="mt-4 grid grid-cols-5 gap-1.5">
        <Action icon={Plus} label="Deposit" onClick={openDeposit} lead />
        <ActionLink icon={TrendingUp} label="Trade" to="/invest" />
        <ActionLink icon={Send} label="Send" to="/payments" />
        <ActionLink icon={ArrowUpRight} label="Predict" to="/invest" search={{ desk: "kalshi" }} />
        <Action icon={ArrowUp} label="Withdraw" onClick={() => setCashOut(true)} gold />
      </div>
        </div>
      </section>

      <div className="mt-5">
        <MarketMap />
      </div>

      <div className="mt-4 rounded-[24px] border border-white/10 bg-[#101210] px-4 py-3">
        <Link to="/wallet" className="flex items-center justify-between">
          <span className="text-sm text-white/70">Buying power</span>
          <span className="font-mono text-sm tabular-nums">{cover ? "Hidden" : owner ? money(power) : "—"}</span>
        </Link>
        {cover ? (
          <p className="mt-2 text-xs text-white/45">Tokens and amounts stay off this screen until the phone key is open.</p>
        ) : (
          <>
            <Mix usdc={pic?.usdc || 0} cash={pic?.phantomCash || 0} sol={pic?.solUsd || 0} />
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Cash k="USDC" v={owner && pic ? money(pic.usdc) : "—"} line="Spendable" />
              <Cash k="Cash" v={owner && pic ? money(pic.phantomCash) : "—"} line="Phantom Cash" />
              <Cash k="SOL" v={owner && pic ? `${pic.sol.toFixed(3)}` : "—"} line={pic && pic.solUsd > 0 ? money(pic.solUsd) : "Network"} />
            </div>
          </>
        )}
      </div>

      <Markets tape={tape} marks={marks} moves={moves} />
      <Trending tape={tape} seed={seedTrend} />
      <Positions pic={pic} tape={tape} owner={owner} marks={marks} moves={moves} cover={cover} holdNote={holdNote} onOpen={setOpenHold} />
      <Movers board={movers} tape={tape} />
      <Activity txs={wallet.w.txs} cover={cover} />
      <News rows={news} />
      {openHold ? (
        <HoldingSheet
          row={{ mint: openHold.mint, symbol: openHold.symbol, qty: openHold.ui, value: openHold.usd, price: openHold.price }}
          move={moves[openHold.mint]}
          mark={marks[openHold.mint]}
          onClose={() => setOpenHold(null)}
        />
      ) : null}

      <Link to="/invest" search={{ desk: "slabs" }} className="glass mt-6 flex min-h-14 items-center justify-between rounded-2xl px-4">
        <span>
          <span className="block text-sm font-semibold">Graded cards</span>
          <span className="block text-xs text-white/45">Collector Crypt slabs and packs · USDC</span>
        </span>
        <span className="text-sm font-semibold text-[#d6ff4a]">Open</span>
      </Link>
      <Link to="/invest" search={{ desk: "private" }} className="glass mt-2 flex min-h-14 items-center justify-between rounded-2xl px-4">
        <span>
          <span className="block text-sm font-semibold">Private AI</span>
          <span className="block text-xs text-white/45">Senda signs the answer. You verify it.</span>
        </span>
        <span className="text-sm font-semibold text-[#d6ff4a]">Open</span>
      </Link>

      <div className="mt-6 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {BOOKS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setBook(item.id)}
            className={cn("min-h-9 shrink-0 rounded-full px-3 text-sm font-medium", book === item.id ? "bg-white text-black" : "bg-white/10 text-white/70")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {book === "evm" && evm.length > 0 ? (
        <p className="mt-3 text-[12px] text-white/45">
          One address on every chain. The token contract holds the balance. The wallet only signs.
          {gasNote ? ` ${gasNote}` : ""}
        </p>
      ) : null}

      <ul className="mt-1 divide-y divide-white/10">
        {book === "evm" ? (
          evm.map((row) => (
            <li key={row.tape}>
              <Link to="/invest" search={{ desk: "tape", find: row.symbol }} className="flex min-h-14 items-center gap-3 py-2 active:bg-white/5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{row.symbol}</span>
                  <span className="block truncate text-[12px] text-white/40">{row.name} · {row.chain}{bags[row.tape] ? ` · ${bags[row.tape]}` : ""}</span>
                </span>
                <span className="font-mono text-[15px] tabular-nums">{px(row.price)}</span>
              </Link>
            </li>
          ))
        ) : rows.length === 0 ? (
          book === "yours" ? <li className="py-8 text-sm text-white/45">Nothing priced on this address yet.</li> : null
        ) : (
          rows.map((row) => <NameRow key={row.mint} row={row} />)
        )}
      </ul>
    </div>
  );
}

const leadBtn = "flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#d6ff4a] text-[10px] font-semibold text-black active:opacity-90";
const restBtn = "flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#16161c] text-[10px] font-medium text-white ring-1 ring-white/10 active:bg-white/10";
const goldBtn = "flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl bg-[#e6c15a] text-[10px] font-semibold text-black shadow-[0_0_16px_rgba(230,193,90,0.55)]";

function Action({ icon: Icon, label, onClick, lead, gold }: { icon: typeof Plus; label: string; onClick: () => void; lead?: boolean; gold?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={gold ? goldBtn : lead ? leadBtn : restBtn}>
      <Icon className="size-4" />
      {label}
    </button>
  );
}

function ActionLink({
  icon: Icon,
  label,
  to,
  search,
}: {
  icon: typeof Plus;
  label: string;
  to: "/invest" | "/payments";
  search?: { desk: "kalshi" };
}) {
  return (
    <Link to={to} search={search} className={restBtn}>
      <Icon className="size-4" />
      {label}
    </Link>
  );
}

function NameRow({ row }: { row: TapeRow }) {
  const down = row.change < 0;
  const body = (
    <>
      <MarkFace icon={row.icon} symbol={row.symbol} mint={row.mint} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{row.symbol}</span>
        <span className="block text-[12px] text-white/40">{row.group === "company" ? "Pre-IPO" : row.group === "listed" ? "Listed" : row.group === "stake" ? "Stake" : "Crypto"}{row.liquidity > 0 ? ` · ${compact(row.liquidity)} pool` : ""}{row.volume > 0 ? ` · ${compact(row.volume)} 24h` : ""}</span>
      </span>
      <span className="text-right">
        <span className="block font-mono text-[15px] tabular-nums">{px(row.price)}</span>
        <span className={cn("block font-mono text-[12px] tabular-nums", down ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
          {row.change >= 0 ? "+" : ""}
          {row.change.toFixed(2)}%
        </span>
        <span className="block font-mono text-[11px] text-white/45 tabular-nums">{delta((row.price * row.change) / 100)}</span>
      </span>
    </>
  );
  const cls = "flex min-h-14 items-center gap-3 py-2 active:bg-white/5";
  if (row.group === "company") {
    return (
      <li>
        <Link to="/invest/name/$symbol" params={{ symbol: row.symbol }} className={cls}>{body}</Link>
      </li>
    );
  }
  const search = { desk: row.group === "listed" ? "xstock" : row.group === "crypto" ? "tape" : "spot", find: row.mint } as const;
  return (
    <li>
      <Link to="/invest" search={search} className={cls}>{body}</Link>
    </li>
  );
}

function Cash({ k, v, line }: { k: string; v: string; line: string }) {
  return (
    <div className="rounded-2xl bg-black/40 px-2.5 py-2 ring-1 ring-white/10">
      <p className="text-[11px] text-white/40">{k}</p>
      <p className="mt-0.5 font-mono text-[13px] tabular-nums">{v}</p>
      <p className="text-[11px] text-white/35">{line}</p>
    </div>
  );
}

function Mix({ usdc, cash, sol }: { usdc: number; cash: number; sol: number }) {
  const total = usdc + cash + sol;
  if (!(total > 0)) return null;
  const parts = [
    { n: usdc, color: "bg-[#c6f56a]" },
    { n: cash, color: "bg-white" },
    { n: sol, color: "bg-[#9945ff]" },
  ].filter((part) => part.n > 0);
  return (
    <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-white/10">
      {parts.map((part) => (
        <span key={part.color} className={part.color} style={{ width: `${(part.n / total) * 100}%` }} />
      ))}
    </div>
  );
}

function Head({ title, to, label }: { title: string; to?: "/invest" | "/payments" | "/wire" | "/vault" | "/books" | "/news"; label?: string }) {
  return (
    <div className="mt-6 flex items-baseline justify-between">
      <h2 className="text-[15px] font-semibold">{title}</h2>
      {to ? (
        <Link to={to} className="text-[13px] text-white/50">{label || "See all"}</Link>
      ) : null}
    </div>
  );
}

const INDEXES = ["SPYx", "QQQx", "SOL", "BTC", "ETH"];

function Trending({ tape, seed }: { tape: TapeRow[]; seed: LiveCoin[] }) {
  const [rows, setRows] = useState<LiveCoin[]>(seed);
  const [miss, setMiss] = useState("");
  useEffect(() => {
    let live = true;
    const pull = () => {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 8000);
      void fetch("/api/desk?op=trending", { signal: ctrl.signal })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("desk"))))
        .then((body: { rows?: LiveCoin[] }) => {
          if (!live) return;
          const next = Array.isArray(body.rows) ? body.rows.filter((row) => row.id && row.symbol && row.price > 0) : [];
          if (next.length) {
            setRows(next.slice(0, 16));
            setMiss("");
          } else if (rows.length === 0 && seed.length === 0) setMiss("The trending book did not come back.");
        })
        .catch(() => {
          if (live && rows.length === 0 && seed.length === 0) setMiss("The trending book did not come back.");
        })
        .finally(() => window.clearTimeout(timer));
    };
    if (seed.length === 0) pull();
    const id = window.setInterval(pull, 8_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [seed.length]);
  const shown = rows.length
    ? rows
    : tape
        .filter((row) => row.price > 0)
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
        .slice(0, 8)
        .map((row) => ({ id: row.mint, symbol: row.symbol, name: row.symbol, price: row.price, change: row.change, icon: row.icon || "", decimals: 6 }));
  return (
    <section>
      <Head title="Trending" to="/invest" />
      {shown.length === 0 ? <p className="mt-2 text-sm text-white/45">{miss || "Reading the trending list."}</p> : null}
      <ul className="mt-1">
        {shown.map((row) => (
          <li key={row.id}>
            <Link to="/invest" search={{ desk: "tape", find: row.id }} className="flex items-center gap-3 py-2.5">
              <MarkFace icon={row.icon} symbol={row.symbol} mint={row.id} size={32} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium tracking-tight">{row.symbol}</span>
                <span className="block truncate text-[12px] text-white/40">{quoteLine(row)}</span>
              </span>
              <span className="text-right">
                <span className="block font-mono text-[14px] tabular-nums">{px(row.price)}</span>
                <span className={cn("mt-0.5 block font-mono text-[12px] tabular-nums", row.change < 0 ? "text-[#ff5d73]" : "text-[#9dff57]")}>
                  {row.change >= 0 ? "+" : ""}{row.change.toFixed(2)}%
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Markets({ tape, marks, moves }: { tape: TapeRow[]; marks: Record<string, TokenMark>; moves: Record<string, HoldMove> }) {
  const live = tape.filter((row) => row.price > 0);
  const head = INDEXES.map((symbol) => live.find((row) => row.symbol === symbol) || null);
  if (!head.some(Boolean)) return null;
  return (
    <section>
      <Head title="Now" to="/wire" />
      {head.some(Boolean) ? (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {head.map((row) => {
            if (!row) return null;
            const mark = marks[row.mint];
            const change = moves[row.mint]?.day ?? row.change;
            const down = change < 0;
            return (
              <Open key={row.mint} row={row} className="flex h-[168px] w-[150px] shrink-0 flex-col rounded-2xl border border-white/10 bg-[#12141a] p-3">
                <span className="flex items-center justify-between gap-2">
                  <MarkFace icon={mark?.icon} symbol={row.symbol} mint={row.mint} size={28} />
                  <Spark line={mark?.line || []} down={down} />
                </span>
                <span className="mt-2 truncate text-[13px] font-semibold">{row.symbol}</span>
                <span className="mt-0.5 font-mono text-[16px] tabular-nums">{px(row.price)}</span>
                <span className={cn("mt-0.5 font-mono text-[12px] font-semibold tabular-nums", down ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
                  {change >= 0 ? "+" : ""}{change.toFixed(2)}% {delta((row.price * change) / 100)}
                </span>
                <span className="mt-0.5 truncate font-mono text-[10px] text-white/40">{row.liquidity > 0 ? `${compact(row.liquidity)} pool` : "Pool not on this print"}{row.volume > 0 ? ` · ${compact(row.volume)} 24h` : ""}</span>
              </Open>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function Positions({ pic, tape, owner, marks, moves, cover, holdNote, onOpen }: { pic: Picture | null; tape: TapeRow[]; owner: string; marks: Record<string, TokenMark>; moves: Record<string, HoldMove>; cover: boolean; holdNote: string; onOpen: (row: Held) => void }) {
  const rows = heldRows(pic, tape).slice().sort((a, b) => b.usd - a.usd);
  const total = rows.reduce((sum, row) => sum + (row.usd > 0 ? row.usd : 0), 0);
  const today = dayMove(pic, tape);
  return (
    <section>
      <Head title="Positions" to="/vault" label="Portfolio" />
      {cover ? (
        <p className="mt-2 text-sm text-white/45">Which tokens you hold is hidden on this phone.</p>
      ) : !owner ? (
        <div className="mt-2 rounded-2xl border border-white/10 bg-[#12141a] px-4 py-4">
          <p className="text-[15px] font-medium">No account on this phone</p>
          <p className="mt-1 text-sm leading-relaxed text-white/45">Positions are the tokens on the account you connect. This book does not invent a balance.</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-2 rounded-2xl border border-white/10 bg-[#12141a] px-4 py-4">
          <p className="text-[15px] font-medium">No tokens on this account</p>
          <p className="mt-1 text-sm leading-relaxed text-white/45">{holdNote || "The chain answered. This address is not holding a token this desk can price."}</p>
        </div>
      ) : (
        <>
          <div className="mt-2 flex items-end justify-between gap-3 rounded-2xl border border-white/10 bg-[#12141a] px-4 py-3">
            <div>
              <p className="text-[11px] tracking-wide text-white/40 uppercase">Held</p>
              <p className="mt-1 font-mono text-[28px] leading-none tabular-nums">{money(total)}</p>
              <p className="mt-1 text-[12px] text-white/40">{rows.length} {rows.length === 1 ? "position" : "positions"}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] tracking-wide text-white/40 uppercase">Today</p>
              <p className={cn("mt-1 font-mono text-[18px] tabular-nums", (today ?? 0) < 0 ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
                {today == null ? "—" : `${today >= 0 ? "+" : "−"}${money(Math.abs(today))}`}
              </p>
            </div>
          </div>
          <ul className="mt-1">
            {rows.map((row) => {
              const move = moves[row.mint];
              const day = move?.day ?? row.change;
              const dollars = row.usd > 0 ? (row.usd * day) / 100 : 0;
              const share = total > 0 ? Math.min(100, (row.usd / total) * 100) : 0;
              const mark = marks[row.mint];
              return (
                <li key={row.mint} className="border-b border-white/10">
                  <button type="button" onClick={() => onOpen(row)} className="flex w-full items-center gap-3 py-3 text-left">
                    <MarkFace icon={mark?.icon} symbol={row.symbol} mint={row.mint} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[16px] font-semibold">{row.symbol}</span>
                        <span className="font-mono text-[16px] tabular-nums">{money(row.usd)}</span>
                      </span>
                      <span className="mt-0.5 flex items-baseline justify-between gap-2 text-[12px]">
                        <span className="truncate text-white/40">{mark?.name && mark.name !== row.symbol ? mark.name : `${qty(row.ui)} @ ${px(row.price)}`}</span>
                        <span className={cn("font-mono tabular-nums", day < 0 ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
                          {dollars >= 0 ? "+" : "−"}{money(Math.abs(dollars))}
                        </span>
                      </span>
                      <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/10">
                        <span className="block h-full bg-[#d6ff4a]" style={{ width: `${share}%` }} />
                      </span>
                    </span>
                    <Spark line={mark?.line || []} down={day < 0} />
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Movers({ board, tape }: { board: { gain: Mover[]; lose: Mover[] } | null; tape: TapeRow[] }) {
  const live = board && (board.gain.length || board.lose.length) ? board : fromTape(tape);
  if (!live) return null;
  return (
    <section>
      <Head title="Movers" to="/invest" />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <MoverCol title="Gainers" rows={live.gain} />
        <MoverCol title="Losers" rows={live.lose} />
      </div>
    </section>
  );
}

function fromTape(tape: TapeRow[]): { gain: Mover[]; lose: Mover[] } | null {
  const rows = tape.filter((row) => row.price > 0 && row.change !== 0);
  const gain = rows.filter((row) => row.change > 0).sort((a, b) => b.change - a.change).slice(0, 4);
  const lose = rows.filter((row) => row.change < 0).sort((a, b) => a.change - b.change).slice(0, 4);
  if (!gain.length && !lose.length) return null;
  const as = (row: TapeRow): Mover => ({
    mint: row.mint,
    symbol: row.symbol,
    name: row.symbol,
    price: row.price,
    change: row.change,
    volume: row.volume || 0,
    liquidity: row.liquidity || 0,
    icon: row.icon || "",
  });
  return { gain: gain.map(as), lose: lose.map(as) };
}

function MoverCol({ title, rows }: { title: string; rows: Mover[] }) {
  return (
    <div className="rounded-2xl glass px-3 py-2">
      <p className="text-[12px] text-white/40">{title}</p>
      <ul>
        {rows.map((row) => {
          const dollars = (row.price * row.change) / 100;
          const moved = Math.abs(dollars) >= 0.01 ? money(Math.abs(dollars)) : Math.abs(dollars) >= 0.0001 ? `$${Math.abs(dollars).toFixed(4)}` : `$${Math.abs(dollars).toPrecision(2)}`;
          return (
            <li key={row.mint}>
              <Link to="/invest" search={{ desk: "tape", find: row.mint }} className="flex items-center gap-2 py-2">
                <MarkFace icon={row.icon} symbol={row.symbol} mint={row.mint} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium">{row.symbol}</span>
                    <span className={cn("font-mono text-[12px] tabular-nums", row.change < 0 ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
                      {row.change >= 0 ? "+" : ""}{row.change.toFixed(2)}%
                    </span>
                  </span>
                  <span className="mt-0.5 flex items-baseline justify-between gap-2 font-mono text-[11px] text-white/40">
                    <span>{px(row.price)}</span>
                    <span>{dollars >= 0 ? "+" : "−"}{moved}</span>
                  </span>
                  <span className="block text-[10px] text-white/30">{compact(row.volume)} 24h · {compact(row.liquidity)} pool</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Activity({ txs, cover }: { txs: { id: string; kind: string; amount: number; ccy: string; note: string; status: string; createdAt: string }[]; cover: boolean }) {
  const fills = listFills().slice(0, 6).map((row) => ({
    id: row.id,
    at: row.at,
    side: row.side,
    title: row.symbol,
    desk: row.desk,
    detail: cover ? "Hidden" : money(row.usd),
    status: row.sig ? "signed" : "noted",
    mark: true,
  }));
  const book = txs.slice(0, 4).map((row) => ({
    id: row.id,
    at: Date.parse(row.createdAt) || 0,
    side: row.kind,
    title: cover ? row.kind : row.note || row.kind,
    desk: cover ? "Hidden" : row.ccy,
    detail: cover ? "Hidden" : `${row.amount} ${row.ccy}`,
    status: row.status,
    mark: false,
  }));
  const rows = [...fills, ...book].sort((a, b) => b.at - a.at).slice(0, 6);
  return (
    <section>
      <Head title="Orders" to="/books" label="Ledger" />
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-white/45">No orders from this account yet.</p>
      ) : (
        <ul className="mt-1 divide-y divide-white/10">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center gap-3 py-2.5">
              {row.mark ? <MarkFace symbol={row.title} size={36} /> : <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#1c1c1e] text-[11px] font-semibold uppercase ring-1 ring-inset ring-white/15">{row.side.slice(0, 1)}</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{cover && row.mark ? "Hidden" : row.title}</span>
                <span className="block text-[11px] text-white/35">{row.side} · {row.desk} · {ago(row.at)}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-mono text-[12px]">{row.detail}</span>
                <span className="block text-[10px] text-white/35">{row.status}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function News({ rows }: { rows: Headline[] }) {
  return (
    <section className="scroll-mt-16">
      <Head title="News" to="/news" />
      {rows.length === 0 ? null : (
        <ul className="mt-1">
          {rows.map((row) => (
            <li key={row.url || row.title} className="border-b border-white/10">
              <button type="button" onClick={() => openArticle({ title: row.title, source: row.source, url: row.url, blurb: row.copy || row.blurb, image: row.image })} className="flex w-full min-w-0 gap-3 py-3 text-left">
                {row.image ? <img src={row.image} alt="" className="h-[72px] w-[72px] shrink-0 rounded-2xl object-cover" /> : <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-2xl bg-[#141614] px-1 text-center text-[10px] font-semibold uppercase tracking-wide text-[#d6ff4a]">{row.source}</span>}
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-3 block text-[16px] leading-snug tracking-tight">{row.title}</span>
                  {row.blurb || row.copy ? <span className="mt-1 line-clamp-3 block text-[13px] leading-snug text-white/60">{row.blurb || row.copy}</span> : null}
                  <span className="mt-1.5 block text-[11px] tracking-wide text-[#c6a36a] uppercase">{row.source}</span>
                  <span className="mt-0.5 block text-[11px] text-white/35" suppressHydrationWarning>{row.desk}{row.at > 0 ? ` · ${ago(row.at)}` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Open({ row, className, children }: { row: TapeRow; className: string; children: ReactNode }) {
  if (row.group === "company") {
    return (
      <Link to="/invest/name/$symbol" params={{ symbol: row.symbol }} className={className}>{children}</Link>
    );
  }
  const search = { desk: row.group === "listed" ? "xstock" : row.group === "crypto" ? "tape" : "spot", find: row.mint } as const;
  return (
    <Link to="/invest" search={search} className={className}>{children}</Link>
  );
}

type Held = TapeRow & { ui: number; usd: number };

function heldRows(pic: Picture | null, tape: TapeRow[]): Held[] {
  if (!pic) return [];
  const byMint = new Map(tape.map((row) => [row.mint, row]));
  const out: Held[] = [];
  const solMint = "So11111111111111111111111111111111111111112";
  if (pic.sol > 0) {
    const sol = tape.find((row) => row.symbol === "SOL") ?? byMint.get(solMint);
    out.push({
      symbol: "SOL",
      mint: sol?.mint || solMint,
      group: "crypto",
      price: sol?.price || (pic.sol > 0 ? pic.solUsd / pic.sol : 0),
      change: sol?.change || 0,
      ui: pic.sol,
      usd: pic.solUsd,
    });
  }
  if (pic.usdc > 0) {
    out.push({ symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", group: "crypto", price: 1, change: 0, ui: pic.usdc, usd: pic.usdc });
  }
  if (pic.phantomCash > 0) {
    out.push({ symbol: "CASH", mint: "CASHx9KJUStyftLFWGvEVf59SGeG9sh5FfcnZMVPCASH", group: "crypto", price: 1, change: 0, ui: pic.phantomCash, usd: pic.phantomCash });
  }
  for (const line of pic.lines) {
    if (!(line.ui > 0)) continue;
    const mark = byMint.get(line.mint);
    out.push({
      symbol: line.symbol,
      mint: line.mint,
      group: line.group,
      price: mark?.price || (line.ui > 0 ? line.usd / line.ui : 0),
      change: mark?.change || 0,
      ui: line.ui,
      usd: line.usd,
    });
  }
  return out.filter((row) => row.usd > 0.005 || row.ui > 0);
}

function Spark({ line, down }: { line: number[]; down: boolean }) {
  if (line.length < 2) return null;
  const min = Math.min(...line);
  const max = Math.max(...line);
  const span = max - min || 1;
  const w = 72;
  const h = 32;
  const d = line
    .map((n, i) => {
      const x = (i / (line.length - 1)) * w;
      const y = h - ((n - min) / span) * (h - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} className="shrink-0" aria-hidden>
      <path d={d} fill="none" stroke={down ? "#ff5d73" : "#c6f56a"} strokeWidth="1.6" />
    </svg>
  );
}

function focusMints(tape: TapeRow[], pic: Picture | null): string[] {
  const ids: string[] = [];
  const add = (mint: string | undefined) => {
    if (mint && mint.length >= 32 && !ids.includes(mint) && ids.length < 12) ids.push(mint);
  };
  for (const symbol of INDEXES) add(tape.find((row) => row.symbol === symbol)?.mint);
  if (pic && pic.sol > 0) add(tape.find((row) => row.symbol === "SOL")?.mint);
  for (const line of pic?.lines || []) add(line.mint);
  const live = tape.filter((row) => row.price > 0 && row.change !== 0).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  for (const row of live.slice(0, 4)) add(row.mint);
  return ids;
}

function pct(n: number | null | undefined) {
  if (n == null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

function compact(n: number) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return money(n);
}

function delta(n: number): string {
  const abs = Math.abs(n);
  const body = abs >= 0.01 ? money(abs) : abs >= 0.0001 ? `$${abs.toFixed(4)}` : `$${abs.toPrecision(2)}`;
  return `${n >= 0 ? "+" : "−"}${body}`;
}

function quoteLine(row: { name?: string; liq?: number; volume?: number }): string {
  const parts = [row.volume && row.volume > 0 ? `${compact(row.volume)} 24h` : "", row.liq && row.liq > 0 ? `${compact(row.liq)} pool` : ""].filter(Boolean);
  return parts.join(" · ") || row.name || "";
}

function ago(at: number) {
  if (!(at > 0)) return "";
  const s = Math.max(0, Date.now() - at) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function qty(n: number) {
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toPrecision(3);
}

function shown(book: Book, tape: TapeRow[], pic: Picture | null): TapeRow[] {
  const live = tape.filter((row) => row.price > 0);
  if (book === "yours") {
    const held = new Set((pic?.lines || []).filter((line) => line.ui > 0).map((line) => line.mint));
    return live.filter((row) => held.has(row.mint));
  }
  if (book === "crypto") return live.filter((row) => row.group === "crypto" || row.group === "stake");
  if (book === "stocks") return live.filter((row) => row.group === "listed");
  if (book === "pre") return live.filter((row) => row.group === "company");
  if (book === "evm") return [];
  const want = WATCH;
  const pin = new Set(want);
  const pinned = want.map((symbol) => live.find((row) => row.symbol === symbol)).filter((row): row is TapeRow => !!row);
  return pinned;
}

function dayMove(pic: Picture | null, tape: TapeRow[]): number | null {
  if (!pic) return null;
  const px = new Map(tape.map((row) => [row.mint, row.change]));
  let sum = 0;
  let any = false;
  for (const line of pic.lines) {
    const change = px.get(line.mint);
    if (change == null || !(line.usd > 0)) continue;
    sum += (line.usd * change) / 100;
    any = true;
  }
  if (pic.solUsd > 0 && px.has("So11111111111111111111111111111111111111112")) {
    const change = px.get("So11111111111111111111111111111111111111112") || 0;
    sum += (pic.solUsd * change) / 100;
    any = true;
  }
  return any ? Math.round(sum * 100) / 100 : null;
}

async function majorsFromCoinGecko(have: Set<string>): Promise<TapeRow[]> {
  const need = MAJOR_CG.filter((row) => !have.has(row.symbol));
  if (!need.length) return [];
  let body: Record<string, { usd?: number; usd_24h_change?: number }> | null = null;
  try {
    body = await geckoMajors();
  } catch {
    body = null;
  }
  if (!body) {
    const response = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=solana,bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true",
      { headers: { accept: "application/json" } },
    );
    if (!response.ok) return [];
    body = (await response.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
  }
  const out: TapeRow[] = [];
  for (const row of need) {
    const name = UNIVERSE.find((item) => item.symbol === row.symbol);
    const quote = body[row.id];
    const price = Number(quote?.usd) || 0;
    if (!name || !(price > 0)) continue;
    out.push({ ...name, price, change: Number(quote?.usd_24h_change) || 0 });
  }
  return out;
}

async function pinnedWithMajors(): Promise<TapeRow[]> {
  const rows = await tapeFromPhone(PINNED).catch(() => [] as TapeRow[]);
  const priced = rows.filter((row) => row.price > 0);
  const have = new Set(priced.map((row) => row.symbol));
  const extra = await majorsFromCoinGecko(have).catch(() => [] as TapeRow[]);
  return [...priced, ...extra];
}

async function loadEvmBook(): Promise<EvmRow[]> {
  const ids = EVM_MARKETS.map((market) => EVM_CG[market.tape]).filter((id): id is string => !!id);
  try {
    const response = await fetch(`https://coins.llama.fi/prices/current/${ids.map((id) => `coingecko:${id}`).join(",")}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) return keptEvm;
    const body = (await response.json()) as { coins?: Record<string, { price?: number }> };
    const coins = body.coins || {};
    const next: EvmRow[] = [];
    for (const market of EVM_MARKETS) {
      const id = EVM_CG[market.tape];
      if (!id) continue;
      const price = Number(coins[`coingecko:${id}`]?.price) || 0;
      if (!(price > 0)) continue;
      next.push({ tape: market.tape, symbol: market.symbol, name: market.name, chain: market.chain, price });
    }
    if (!next.length) return keptEvm;
    const prior = new Map(keptEvm.map((row) => [row.tape, row]));
    for (const row of next) prior.set(row.tape, row);
    keptEvm = EVM_MARKETS.flatMap((market) => {
      const row = prior.get(market.tape);
      return row ? [row] : [];
    });
  } catch {
    return keptEvm;
  }
  return keptEvm;
}

async function tapeFromPhone(names: typeof UNIVERSE = UNIVERSE): Promise<TapeRow[]> {
  const chunks: Array<typeof UNIVERSE> = [];
  for (let i = 0; i < names.length; i += 20) chunks.push(names.slice(i, i + 20));
  const rows: TapeRow[] = [];
  await Promise.all(
    chunks.map(async (chunk) => {
      const response = await fetch(`https://lite-api.jup.ag/price/v3?ids=${chunk.map((name) => name.mint).join(",")}`, {
        headers: { accept: "application/json" },
      });
      if (!response.ok) return;
      const body = (await response.json()) as Record<string, { usdPrice?: number; priceChange24h?: number }>;
      for (const name of chunk) {
        const price = Number(body[name.mint]?.usdPrice) || 0;
        if (price > 0) rows.push({ ...name, price, change: Number(body[name.mint]?.priceChange24h) || 0 });
      }
    }),
  );
  return rows;
}

function money(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function px(n: number) {
  if (!(n > 0)) return "—";
  if (n >= 1000) return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  return `$${n.toPrecision(3)}`;
}
