import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  IdCard,
  Activity,
  Boxes,
  ArrowLeftRight,
  BookOpen,
  FileText,
  Bot,
  CreditCard,
  Gamepad2,
  Globe,
  Hexagon,
  LayoutGrid,
  KeyRound,
  Send,
  LineChart,
  ListOrdered,
  Lock,
  Menu,
  MessageCircle,
  Newspaper,
  PanelLeft,
  PieChart,
  Radar,
  ScrollText,
  Shield,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Smartphone,
  Tv,
  UserRound,
  Wallet,
  Zap,
  Bell,
} from "lucide-react";
import { postNotice } from "@/lib/notices";
import { ArticleHost } from "@/components/article-sheet";
import { MiniSenda } from "@/components/mini-senda";
import { FundSheet } from "@/components/fund-sheet";
import { WalletMark } from "@/components/wallet-mark";
import { TransactionRecovery } from "@/components/transaction-recovery";
import { startFaces, MarkFace } from "@/components/holding-cards";
import { CoinTicker } from "@/components/coin-ticker";
import { DeskAccounts } from "@/components/desk-accounts";
import { openBearer, bearerToken } from "@/lib/bear-link";
import { searchTape, type TapeRow } from "@/lib/world-book";
import { findLaunched } from "@/lib/launched";
import { ReclaimButton, ReclaimHost } from "@/components/dock-tools";
import { WalletPicker } from "@/components/wallet-picker";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { SignedIn, UserButton } from "@/lib/auth/gates";
import { listWorkers } from "@/lib/agent-workspace";
import { readChain, connectPhantom, phantomProvider, waitForInjected, pickOwner, liveSolAddress, invalidateChain, rememberPhantom, rememberedPhantom } from "@/lib/phantom";
import { humanWalletError, injectedWallet, insideWalletApp, isPhoneBrowser, phantomBrowseHref, takeBuyAgain } from "@/lib/mobile-wallet";
import { chosenAccount, connectWallet, seatLabel, watchAccount } from "@/lib/wallets";
import { loadClearing } from "@/lib/clearing";
import { buildPicture, quoteHeld, type Picture } from "@/lib/money-picture";
import { loadPulse } from "@/lib/universe";
import { notePace } from "@/lib/pace";
import { solscanTx } from "@/lib/chain-book";
import { listTrades, onTrades, showReceipt, type TradeFill } from "@/lib/trade-log";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { to: "/", label: "Home", icon: LayoutGrid },
  { to: "/private", label: "Bearer", icon: KeyRound },
  { to: "/invest", label: "Trade", icon: Hexagon },
  { to: "/wire", label: "Markets", icon: Radar },
  { to: "/wallet", label: "Swap", icon: ArrowLeftRight },
  { to: "/social", label: "Play", icon: Gamepad2 },
  { to: "/cards", label: "Pay", icon: CreditCard },
  { to: "/work", label: "Work", icon: SquarePen },
  { to: "/agents", label: "AI Agent", icon: Bot },
  { to: "/payments", label: "Send", icon: Wallet },
  { to: "/world", label: "World", icon: Globe },
  { to: "/chat", label: "Lockmail", icon: MessageCircle },
  { to: "/wallets", label: "Wallets", icon: Boxes },
  { to: "/vault", label: "Vault", icon: Lock },
] as const;

const BOOKS = [
  { to: "/invest" as const, label: "Crypto", search: { desk: "spot", market: "Crypto" } },
  { to: "/invest" as const, label: "Long / short", search: { desk: "hl" } },
  { to: "/invest" as const, label: "Terminal", search: { desk: "spot" } },
  { to: "/invest" as const, label: "Stocks", search: { desk: "spot", market: "Listed" } },
  { to: "/invest" as const, label: "Pre-IPO", search: { desk: "spot", market: "PreStocks" } },
  { to: "/invest" as const, label: "Predict", search: { desk: "kalshi" } },
  { to: "/invest" as const, label: "Polymarket", search: { desk: "spot", market: "Predict" } },
  { to: "/invest" as const, label: "Perps", search: { desk: "perps" } },
  { to: "/invest" as const, label: "Stables", search: { desk: "spot", market: "Stables" } },
  { to: "/invest" as const, label: "FX", search: { desk: "spot", market: "FX" } },
  { to: "/invest" as const, label: "FX & metals", search: { desk: "spot", market: "Metals" } },
  { to: "/invest" as const, label: "Commodities", search: { desk: "spot", market: "Commodities" } },
  { to: "/invest" as const, label: "Options", search: { desk: "options" } },
  { to: "/invest" as const, label: "Private", search: { desk: "private" } },
  { to: "/invest" as const, label: "Baskets", search: { desk: "baskets" } },
  { to: "/invest" as const, label: "Futures", search: { desk: "futures" } },
  { to: "/invest" as const, label: "PreStocks", search: { desk: "spot", market: "PreStocks" } },
  { to: "/invest" as const, label: "xStocks", search: { desk: "spot", market: "Listed" } },
  { to: "/invest" as const, label: "Spot", search: { desk: "spot", market: "Spot" } },
] as const;

const MORE = [
  { to: "/ledger", label: "Ledger", icon: Activity },
  { to: "/finance", label: "Finance", icon: PieChart },
  { to: "/pay", label: "Pay", icon: Send },
  { to: "/bridge", label: "Bridge", icon: ArrowLeftRight },
  { to: "/payments/exchange", label: "Currency", icon: ArrowLeftRight },
  { to: "/cover", label: "Cover", icon: Shield },
  { to: "/shield", label: "SendaShield", icon: ShieldCheck },
  { to: "/orders", label: "Orders", icon: ListOrdered },
  { to: "/launch", label: "Launch", icon: Zap },
  { to: "/devnet", label: "Devnet", icon: Hexagon },
  { to: "/zcash", label: "Zcash", icon: Lock },
  { to: "/contracts", label: "Contracts", icon: ScrollText },
  { to: "/books", label: "Books", icon: BookOpen },
  { to: "/docs", label: "Documents", icon: FileText },
  { to: "/changelog", label: "Changelog", icon: ScrollText },
  { to: "/passport", label: "Passport", icon: IdCard },
  { to: "/more", label: "Settings", icon: UserRound },
  { to: "/pro", label: "Pro", icon: Sparkles },
  { to: "/feedback", label: "Feedback", icon: MessageCircle },
  { to: "/notes", label: "Notes", icon: SquarePen },
  { to: "/esim", label: "eSIM", icon: Smartphone },
] as const;

const SEARCH: { label: string; where: string; keys: string; to: "/" | "/invest" | "/wire" | "/wallet" | "/wallets/activity" | "/payments" | "/payments/shop" | "/payments/mexico" | "/payments/house" | "/payments/rails" | "/private" | "/tickets" | "/pay" | "/bridge" | "/shield" | "/solana/edges" | "/solana/things" | "/solana/launch" | "/agents" | "/agents/meter" | "/agents/grants" | "/devnet" | "/zcash" | "/pre" | "/vault" | "/vault/loans" | "/social" | "/work" | "/cards" | "/global" | "/world" | "/passport" | "/equities/liquidity" | "/equities/bullish" | "/ideas" | "/esim" | "/collect" | "/predict"; search?: Record<string, string | number> }[] = [
  { label: "Bearer", where: "Cash", keys: "bearer private sendaprivate tickets cash notes claim voucher code sol", to: "/private" },
  { label: "Pay", where: "Cash", keys: "pay handle email venmo cash app revolut zelle claim link loofta", to: "/pay" },
  { label: "Radar", where: "Trade", keys: "radar screener analytics gainers losers wallet charts", to: "/invest", search: { desk: "wrap" } },
  { label: "Shares", where: "Trade", keys: "backpack securities aapl nvda", to: "/invest", search: { desk: "term" } },
  { label: "Quotes", where: "Trade", keys: "spot quotes", to: "/invest", search: { desk: "spot" } },
  { label: "World", where: "Send", keys: "world cngn moneygram international places", to: "/world" },
  { label: "FX and metals", where: "Trade", keys: "fx forex gold silver metals", to: "/invest", search: { desk: "world" } },
  { label: "Commodities", where: "Trade", keys: "oil commodities energy", to: "/invest", search: { desk: "comms" } },
  { label: "Options", where: "Trade", keys: "calls puts options", to: "/invest", search: { desk: "options" } },
  { label: "Stack", where: "Trade", keys: "stack covered call kamino jupiter option premium", to: "/invest", search: { desk: "stack" } },
  { label: "Ideas", where: "Desk", keys: "idea thesis mark conviction post vow research", to: "/ideas" },
  { label: "Perps", where: "Trade", keys: "perpetual perps jupiter sol eth btc", to: "/invest", search: { desk: "perps" } },
  { label: "Long / short", where: "Trade", keys: "long short hyperliquid perps gold fx stocks 24/7 bitso", to: "/invest", search: { desk: "hl" } },
  { label: "Private perps", where: "Trade", keys: "anthropic ant anth openai spacex shein unitree private pre-ipo valuation liquid", to: "/invest", search: { desk: "hl", book: "private" } },
  { label: "PreStocks", where: "Trade", keys: "pre ipo prestocks", to: "/invest", search: { desk: "pre" } },
  { label: "xStocks", where: "Trade", keys: "stocks etf spy", to: "/invest", search: { desk: "xstock" } },
  { label: "Futures", where: "Trade", keys: "futures fdv", to: "/invest", search: { desk: "futures" } },
  { label: "Loans", where: "Vault", keys: "borrow kamino aave loans", to: "/vault/loans" },
  { label: "Bridge", where: "Bridge", keys: "bridge swap chains networks protocols debridge relay lifi mayan wormhole cctp", to: "/bridge" },
  { label: "Hedge", where: "Trade", keys: "hedge short", to: "/invest", search: { desk: "hedge" } },
  { label: "Cover", where: "Trade", keys: "cover insure", to: "/invest", search: { desk: "cover" } },
  { label: "Crypto", where: "Trade", keys: "crypto coins bitcoin sol eth jupiter", to: "/invest", search: { desk: "tape" } },
  { label: "Markets", where: "Markets", keys: "markets wire news", to: "/wire" },
  { label: "Swap", where: "Wallet", keys: "swap convert usdc", to: "/wallet" },
  { label: "Send", where: "Pay", keys: "send pay link instant qr ramp lifi convert usdc balance", to: "/payments" },
  { label: "SendaShield", where: "Security", keys: "shield investigation exploit flash loan case security zach hylo", to: "/shield" },
  { label: "Shop", where: "Pay", keys: "shop merchant bill qr tip counter usdc", to: "/payments/shop" },
  { label: "House rails", where: "Pay", keys: "spei mexico guatemala el salvador ach pix house rails rosis sendapay nigeria naira ngn opay palmpay kuda moniepoint", to: "/payments/house" },
  { label: "Devnet", where: "Agents", keys: "devnet faucet airdrop agent wallet launch project", to: "/devnet" },
  { label: "Zcash", where: "Wallets", keys: "zcash zec cicero zucchini zashi shielded", to: "/zcash" },
  { label: "Solana edges", where: "Solana", keys: "solana edges clock nonce memo token-2022 transfer hook durable fee market ed25519 notary pyusd", to: "/solana/edges" },
  { label: "Things", where: "Solana", keys: "things seal lineage pass handoff tokenization proof custody memory lab crew device memo not a trade", to: "/solana/things" },
  { label: "Launch", where: "Solana", keys: "launch product software edition seat entitlement split usdc tokenize catalog", to: "/solana/launch" },
  { label: "Meter", where: "Agents", keys: "x402 exact meter license liquidity parallax devnet event book agent pay", to: "/agents/meter" },
  { label: "Grants", where: "Agents", keys: "grant permission scope cap phantom memo agent send trade", to: "/agents/grants" },
  { label: "Activity", where: "Wallet", keys: "activity receipts pending sends recipients recovery balances", to: "/wallets/activity" },
  { label: "Cash rails", where: "Pay", keys: "western union usdpt moneygram cash rails breakpoint zelle solana", to: "/payments/rails" },
  { label: "Predict", where: "Predictions", keys: "kalshi predict predictions", to: "/predict" },
  { label: "Polymarket", where: "Trade", keys: "polymarket predict poly", to: "/invest", search: { desk: "poly" } },
  { label: "eSIM", where: "Line", keys: "esim esim travel data sim cellular roaming mexico japan", to: "/esim" },
  { label: "Liquidity", where: "Trade", keys: "liquidity issuer jupiter ultra", to: "/equities/liquidity" },
  { label: "Bullish", where: "Trade", keys: "bullish blsh lend issuer", to: "/equities/bullish" },
  { label: "Slabs", where: "Collectibles", keys: "cards slabs packs collector crypt pokemon psa collectibles", to: "/collect" },
  { label: "Baskets", where: "Trade", keys: "basket baskets recipe stake yield universes", to: "/invest", search: { desk: "baskets" } },
  { label: "Vault", where: "Vault", keys: "portfolio vault balances kamino yield", to: "/vault" },
];

function moneyUsd(n: number): string {
  if (n >= 1) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `$${n.toPrecision(3)}`;
}

function compactUsd(n: number): string {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return moneyUsd(n);
}

function tabOn(pathname: string, to: string) {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function AppShell({ children }: { children: ReactNode }) {
  const [booksOpen, setBooksOpen] = useState(false);
  const [tradeBooks, setTradeBooks] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreAt = useRef(0);
  const [walletsOpen, setWalletsOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const here = useRouterState({ select: (s) => s.location.search as { desk?: string; market?: string } });
  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);
  const onBook = pathname === "/invest" || BOOKS.some((b) => tabOn(pathname, b.to));
  const navigate = useNavigate();
  const { user } = useCurrentUserState();
  const { w, linkChain } = useWallet();
  const [liveOwner, setLiveOwner] = useState(() => (typeof window === "undefined" ? "" : liveSolAddress() || rememberedPhantom()));
  const [view, setView] = useState(() => (typeof sessionStorage === "undefined" ? "" : chosenAccount()));
  const linked = useRef("");
  useEffect(() => {
    const pull = () => {
      const next = liveSolAddress();
      if (next) setLiveOwner(next);
    };
    pull();
    const id = window.setInterval(pull, 2000);
    return () => window.clearInterval(id);
  }, []);
  const owner = pickOwner(w.links);
  const seat = owner || liveOwner || rememberedPhantom();
  const shownAccount = view || seat;
  const [q, setQ] = useState("");
  const [coins, setCoins] = useState<TapeRow[]>([]);
  const [notices, setNotices] = useState(false);
  const [fills, setFills] = useState<TradeFill[]>([]);
  const [rail, setRail] = useState(true);
  const phantomLink = w.links.find((l) => l.kind === "phantom");
  const [leadTick, setLeadTick] = useState(0);
  useEffect(() => watchAccount(() => setLeadTick((n) => n + 1)), []);
  const walletSeat = seatLabel(w.links);
  void leadTick;
  const shownAddr = walletSeat.address || (walletSeat.id === "phantom" ? phantomLink?.address || liveOwner || rememberedPhantom() : "");
  const maskLink = w.links.find((l) => l.kind === "evm");
  const home = pathname === "/";

  useEffect(() => {
    startFaces();
  }, []);
  useEffect(() => {
    const seen = { sig: "" };
    const pull = () => {
      const rows = listTrades();
      setFills(rows);
      const top = rows[0];
      if (top && seen.sig && top.signature !== seen.sig) {
        const verb = top.side === "sell" ? "Sold" : top.side === "send" ? "Sent" : "Bought";
        postNotice({ kind: "fill", title: `${verb} ${top.symbol}`, body: `$${top.usd.toFixed(2)} signed on this phone.` });
      }
      if (top) seen.sig = top.signature;
    };
    pull();
    return onTrades(pull);
  }, []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setCoins([]);
      return;
    }
    let live = true;
    const id = window.setTimeout(() => {
      searchTape({ data: query })
        .then((rows) => {
          if (!live) return;
          const house: TapeRow[] = findLaunched(query).map((row) => ({
            id: row.mint,
            symbol: row.symbol,
            name: `${row.name} · minted here`,
            price: row.supply > 0 ? row.valuation / row.supply : null,
            change: null,
            mcap: row.valuation > 0 ? row.valuation : undefined,
          }));
          const seen = new Set<string>();
          const both = [...house, ...rows].filter((row) => {
            if (seen.has(row.id)) return false;
            seen.add(row.id);
            return true;
          });
          setCoins(both.slice(0, 16));
        })
        .catch(() => {
          if (!live) return;
          setCoins(findLaunched(query).map((row) => ({
            id: row.mint,
            symbol: row.symbol,
            name: `${row.name} · minted here`,
            price: row.supply > 0 ? row.valuation / row.supply : null,
            change: null,
          })));
        });
    }, 180);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [q]);

  useEffect(() => {
    const hint = insideWalletApp() ? takeBuyAgain() : null;
    if (hint) toast(hint);
  }, []);

  useEffect(() => {
    let live = true;
    void (async () => {
      const injected = phantomProvider() ?? (await waitForInjected(insideWalletApp() ? 4000 : 800));
      if (!live || !injected?.connect) return;
      const already = injected.publicKey?.toString();
      if (already) {
        rememberPhantom(already);
        const linkedNow = linkChain(already, "Phantom", "phantom");
        if (!linkedNow.ok && linkedNow.error !== "Already linked.") return;
        invalidateChain(already);
        return;
      }
      try {
        const addr = await connectPhantom({ onlyIfTrusted: true });
        if (!addr || !live) return;
        rememberPhantom(addr);
        const linkedNow = linkChain(addr, "Phantom", "phantom");
        if (!linkedNow.ok && linkedNow.error !== "Already linked.") return;
        invalidateChain(addr);
      } catch {
        // Not already approved. The button at the bottom connects. Asking again reloads the wallet browser.
      }
    })();
    return () => {
      live = false;
    };
    // Once. A timer that calls connect() reloads Phantom's own browser.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (window.localStorage.getItem("rail.open") === "0") setRail(false);
  }, []);

  useEffect(() => {
    try {
      const here = window.location.href;
      const saved = sessionStorage.getItem("senda.claim.href") || "";
      const source = /\/c\/|\/private#/.test(here) || window.location.hash.length > 40 ? here : saved;
      if (!source) return;
      if (window.location.pathname.startsWith("/c/")) return;
      const opened = openBearer(source);
      if (!opened) return;
      sessionStorage.removeItem("senda.claim.href");
      if (window.location.pathname === "/private" && window.location.hash.length > 40) return;
      void navigate({ to: "/c/$token", params: { token: bearerToken(opened.secret, opened.label) } });
    } catch {
      /* the phone blocked storage */
    }
  }, [navigate]);

  function toggleRail() {
    setRail((open) => {
      const next = !open;
      window.localStorage.setItem("rail.open", next ? "1" : "0");
      return next;
    });
  }

  return (
    <ReclaimHost>
    <div className="flex h-dvh overflow-hidden bg-black text-fg">
      <aside className={cn("hidden h-full shrink-0 flex-col border-r border-white/10 bg-black lg:flex", rail ? "w-56" : "w-[68px]")}>
        <div className={cn("flex items-center pt-4 pb-3", rail ? "gap-2 px-3" : "justify-center px-2")}>
          <Link to="/" className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent text-accent-fg" title="Senda">
            <Zap className="size-4" />
          </Link>
          {rail ? <span className="font-display text-[15px] tracking-tight">Senda</span> : null}
          <button
            type="button"
            onClick={toggleRail}
            aria-label={rail ? "Collapse the column" : "Open the column"}
            title={rail ? "Collapse" : "Open"}
            className={cn("grid size-8 place-items-center rounded-lg text-subtle hover:bg-white/5 hover:text-fg", rail ? "ml-auto" : "hidden")}
          >
            <PanelLeft className="size-4" />
          </button>
        </div>
        {!rail ? (
          <button
            type="button"
            onClick={toggleRail}
            aria-label="Open the column"
            title="Open"
            className="mx-auto mb-2 grid size-8 place-items-center rounded-lg text-subtle hover:bg-white/5 hover:text-fg"
          >
            <PanelLeft className="size-4" />
          </button>
        ) : null}
        <nav className={cn("flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto", rail ? "px-2" : "px-2")}>
          {PRIMARY.map((t) => (
            <div key={t.to}>
              <div className="flex items-center">
                <div className="min-w-0 flex-1">
                  <NavLink to={t.to} label={t.label} icon={t.icon} on={tabOn(pathname, t.to) || (t.to === "/invest" && onBook)} compact={!rail} />
                </div>
                {t.to === "/invest" && rail ? (
                  <button type="button" aria-label="Books under Trade" onClick={() => setBooksOpen((v) => !v)} className="mr-1 rounded-lg px-2 py-1 text-xs text-subtle hover:bg-white/5">
                    {booksOpen ? "–" : "+"}
                  </button>
                ) : null}
              </div>
              {t.to === "/invest" && booksOpen && rail ? (
                <div className="ml-4 border-l border-white/10 pl-2">
                  {BOOKS.map((b) => {
                    const on = b.search.market ? here.market === b.search.market : here.desk === b.search.desk && !here.market;
                    return (
                      <Link key={b.label} to={b.to} search={b.search} className={cn("block rounded-lg px-2 py-1.5 text-sm", on ? "font-medium text-fg" : "text-subtle hover:text-fg")}>
                        {b.label}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ))}
          <div className="mt-3 border-t border-white/8 pt-2">
            <Link to="/more" hash="deposit" className={cn("block rounded-lg px-2 py-1.5 text-sm text-subtle hover:text-fg", rail ? "" : "truncate text-center text-[10px]")}>
              {rail ? "Deposit" : "Dep"}
            </Link>
            {MORE.map((t) => (
              <NavLink key={t.to} to={t.to} label={t.label} icon={t.icon} on={tabOn(pathname, t.to)} quiet compact={!rail} />
            ))}
          </div>
        </nav>
        <div className={cn("border-t border-border py-3", rail ? "px-2" : "px-2")}>
          <Link
            to="/safe"
            title="Vault"
            className={cn("mb-2 min-h-9 rounded-full bg-accent font-semibold text-accent-fg", rail ? "flex w-full items-center justify-center px-3 text-[12px]" : "mx-auto grid size-9 place-items-center")}
          >
            {rail ? "Vault" : <Lock className="size-3.5" />}
          </Link>
          <div className={cn("mb-2 flex items-stretch gap-1.5", rail ? "" : "flex-col items-center")}>
            <a
              href={walletSeat.id === "phantom" ? phantomBrowseHref(pathname) : "#"}
              title={shownAddr ? `${walletSeat.name} ${shownAddr.slice(0, 4)}…` : `Connect ${walletSeat.name}`}
              onClick={(e) => {
                if (walletSeat.id !== "phantom" || injectedWallet() || insideWalletApp() || !isPhoneBrowser()) {
                  e.preventDefault();
                  void connectWallet(walletSeat.id)
                    .then((got) => {
                      if (walletSeat.id === "phantom") rememberPhantom(got.address);
                      invalidateChain(got.address);
                      const linkedNow = linkChain(got.address, got.label || walletSeat.name, walletSeat.id === "phantom" ? "phantom" : "solana");
                      if (!linkedNow.ok && linkedNow.error !== "Already linked.") toast.error(linkedNow.error || `${walletSeat.name} did not stay.`);
                    })
                    .catch((err) => toast.error(humanWalletError(err instanceof Error ? err.message : `${walletSeat.name} did not connect.`)));
                }
              }}
              className={cn(
                "gloss-yellow flex flex-col justify-between rounded-2xl font-semibold",
                rail ? "min-h-[76px] min-w-0 flex-1 px-3 py-2" : "size-11 items-center justify-center text-[11px]",
              )}
            >
              {rail ? (
                <>
                  <span className="flex items-center gap-1.5 text-[10px] tracking-[0.14em] uppercase">
                    <WalletMark id={walletSeat.id} size={16} />
                    {walletSeat.name}
                  </span>
                  <span className="truncate text-sm">{shownAddr ? `${shownAddr.slice(0, 4)}…${shownAddr.slice(-4)}` : "Connect"}</span>
                </>
              ) : (
                <WalletMark id={walletSeat.id} size={22} />
              )}
            </a>
            <button
              type="button"
              title={maskLink ? `MetaMask ${maskLink.address.slice(0, 6)}…` : "Connect MetaMask"}
              onClick={() => {
                void connectWallet("metamask")
                  .then((got) => {
                    const linkedNow = linkChain(got.address, "MetaMask", "evm");
                    if (!linkedNow.ok && linkedNow.error !== "Already linked.") toast.error(linkedNow.error || "MetaMask did not stay.");
                  })
                  .catch((e) => toast.error(e instanceof Error ? e.message : "MetaMask did not connect."));
              }}
              className={cn(
                "glass flex flex-col items-center justify-center gap-0.5 rounded-2xl font-semibold",
                rail ? "w-14 shrink-0 text-[10px]" : "size-8 text-[10px]",
              )}
            >
              <WalletMark id="metamask" size={rail ? 22 : 16} />
              {rail ? (maskLink ? maskLink.address.slice(0, 4) : "Mask") : null}
            </button>
            <ReclaimButton className={cn("glass flex flex-col items-center justify-center rounded-2xl text-[10px] font-semibold", rail ? "h-14 w-16 shrink-0" : "size-11")} />
          </div>
          {rail ? <RailMoney owner={shownAccount} cash={w.balances.USD || 0} /> : null}
          <div className={cn("mt-2", rail ? "px-1" : "flex justify-center")}>
            <DeskAccounts
              links={w.links}
              view={shownAccount}
              compact={!rail}
              onView={setView}
              onLive={(addr) => {
                setLiveOwner(addr);
                if (linked.current === addr) return;
                linked.current = addr;
                linkChain(addr, "Phantom", "phantom");
              }}
            />
            {user && !user.isDevFallback ? (
              <SignedIn>
                <UserButton />
              </SignedIn>
            ) : null}
            {rail ? (
              <Link to="/legal" className="mt-2 block px-1 text-[11px] text-subtle hover:text-fg">
                Privacy
              </Link>
            ) : null}
          </div>
        </div>
      </aside>
      <div className="senda-stage flex h-dvh min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="z-30 shrink-0">
        {home ? null : <CoinTicker />}
        {home ? null : <ChainChip owner={shownAccount} cash={w.balances.USD || 0} />}
        <header className={cn("px-4 py-2 lg:py-1.5", home ? "pointer-events-none bg-transparent" : "bg-[#050508]/90 backdrop-blur")}>
          <div className="flex items-center gap-3">
            <form
              className={cn("relative min-w-0 w-full flex-1", home && "pointer-events-auto")}
              onSubmit={(e) => {
                e.preventDefault();
                const key = q.trim().toLowerCase();
                setQ("");
                if (!key) return;
                if (coins[0]) {
                  void navigate({ to: "/invest", search: { desk: "tape", find: coins[0].id } });
                  return;
                }
                if (key === "send") void navigate({ to: "/payments" });
                else if (key === "add") void navigate({ to: "/payments", search: { act: "add" } });
                else if (key === "card" || key === "cards" || key === "shop") void navigate({ to: "/cards", search: { spend: 0 } });
                else if (key === "wallets") void navigate({ to: "/wallet", search: { lane: "wallets" } });
                else if (key === "stake") void navigate({ to: "/wallet", search: { lane: "stake" } });
                else if (key === "exchange" || key === "convert" || key === "wallet" || key === "swap") void navigate({ to: "/wallet" });
                else if (key === "vault" || key === "portfolio" || key === "kamino") void navigate({ to: "/vault" });
                else if (key === "revolut") void navigate({ to: "/revolut" });
                else if (key === "phantom") void navigate({ to: "/phantom" });
                else if (key === "metamask" || key === "mask") void navigate({ to: "/metamask" });
                else if (key === "contracts" || key === "contract") void navigate({ to: "/contracts" });
                else if (key === "idea" || key === "ideas" || key === "conviction") void navigate({ to: "/ideas" });
                else if (key === "play") void navigate({ to: "/social" });
                else if (key === "agent" || key === "agents") void navigate({ to: "/agents" });
                else if (key === "work" || key === "make") void navigate({ to: "/work" });
                else if (key === "trade" || key === "solana") void navigate({ to: "/invest", search: key === "solana" ? { lane: "solana" } : {} });
                else if (key === "markets" || key === "wire") void navigate({ to: "/wire" });
                else if (key === "tv" || key === "market") void navigate({ to: "/market" });
                else if (key === "spot" || key === "tape") void navigate({ to: "/radar" });
                else if (key === "radar") void navigate({ to: "/wire" });
                else if (key === "books") void navigate({ to: "/books" });
                else if (key === "account" || key === "more") void navigate({ to: "/more" });
                else if (key === "docs" || key === "doc") void navigate({ to: "/docs" });
                else if (key === "home") void navigate({ to: "/" });
                else if (key === "pre" || key === "prestocks") void navigate({ to: "/pre" });
                else void navigate({ to: "/pre", search: { q: key } });
              }}
            >
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search markets, names, products"
                className="glass-sheet min-h-11 w-full rounded-full px-4 text-sm outline-none"
              />
              {q.trim() ? (
                <ul className="glass-sheet absolute inset-x-0 top-12 z-50 max-h-80 overflow-y-auto rounded-2xl bg-[#101210]/95 py-1">
                  {coins.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setQ("");
                          setCoins([]);
                          void navigate({ to: "/invest", search: { desk: "tape", find: row.id } });
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left"
                      >
                        <MarkFace icon={row.icon} symbol={row.symbol} mint={row.id} size={32} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{row.symbol}</span>
                          <span className="block truncate text-[11px] text-white/40">{row.name}{row.mcap ? ` · ${compactUsd(row.mcap)} MC` : ""}</span>
                        </span>
                        <span className="text-right">
                          <span className="block font-mono text-sm tabular-nums">{row.price ? moneyUsd(row.price) : "—"}</span>
                          <span className={cn("block font-mono text-[11px] tabular-nums", (row.change || 0) < 0 ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
                            {row.change == null ? "" : `${row.change >= 0 ? "+" : ""}${row.change.toFixed(2)}%`}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                  {SEARCH.filter((row) => `${row.label} ${row.keys}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 4).map((row) => (
                    <li key={row.label}>
                      <button
                        type="button"
                        onClick={() => {
                          setQ("");
                          void navigate({ to: row.to, search: row.search as never });
                        }}
                        className="flex w-full items-baseline justify-between gap-3 px-4 py-2 text-left"
                      >
                        <span className="text-sm font-semibold">{row.label}</span>
                        <span className="text-[11px] text-white/40">{row.where}</span>
                      </button>
                    </li>
                  ))}
                  <li>
                    <button type="submit" className="w-full px-4 py-2 text-left text-sm text-white/50">
                      {coins.length ? "Open the top match" : `Search Jupiter for “${q.trim()}”`}
                    </button>
                  </li>
                </ul>
              ) : null}
            </form>
            <button
              type="button"
              aria-label="Signed trades"
              onClick={() => setNotices(true)}
              className={cn("pointer-events-auto relative grid size-10 place-items-center rounded-full border border-white/10 text-muted", home && "bg-[#050508]")}
            >
              <Bell className="size-4" />
              {fills.length ? <span className="absolute top-2 right-2 size-1.5 rounded-full bg-[#d7e36a]" /> : null}
            </button>
          </div>
        </header>
        </div>
        <div className="relative min-h-0 flex-1">
          <div className={cn("absolute inset-0", pathname.startsWith("/agents") ? "overflow-hidden" : "overflow-y-auto pb-[calc(9.25rem+env(safe-area-inset-bottom))] lg:pb-0")}>
            {children}
          </div>
        </div>
      </div>
      {moreOpen && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[200] lg:hidden">
              <button type="button" aria-label="Close" className="absolute inset-x-0 top-0 bg-black/50 bottom-[calc(8.5rem+env(safe-area-inset-bottom))]" onClick={() => { if (Date.now() - moreAt.current < 450) return; setMoreOpen(false); }} />
              <div className="glass-sheet absolute inset-x-3 z-10 max-h-[70vh] overflow-y-auto rounded-[28px] p-2 bottom-[calc(8.2rem+env(safe-area-inset-bottom))]">
            <p className="px-3 pt-2 pb-1 text-[10px] tracking-[0.14em] text-subtle uppercase">Move</p>
            {PRIMARY.filter((t) => !["/", "/invest", "/agents", "/vault", "/wire"].includes(t.to)).map((t) => (
              <NavLink key={t.to} to={t.to} label={t.label} icon={t.icon} on={tabOn(pathname, t.to)} close={() => setMoreOpen(false)} />
            ))}
            <p className="px-3 pt-3 pb-1 text-[10px] tracking-[0.14em] text-white/35 uppercase">Account</p>
            <NavLink to="/ledger" label="Ledger" icon={Activity} on={tabOn(pathname, "/ledger")} close={() => setMoreOpen(false)} />
            <NavLink to="/finance" label="Finance" icon={PieChart} on={tabOn(pathname, "/finance")} close={() => setMoreOpen(false)} />
            <p className="px-3 pt-3 pb-1 text-[10px] tracking-[0.14em] text-white/35 uppercase">Deposit</p>
            <Link to="/more" hash="deposit" onClick={() => setMoreOpen(false)} className="flex h-11 items-center rounded-xl px-3 text-sm font-semibold">
              More ways to pay
            </Link>
            <p className="px-3 pt-3 pb-1 text-[10px] tracking-[0.14em] text-white/35 uppercase">Play</p>
            <NavLink to="/social" label="Games" icon={Gamepad2} on={tabOn(pathname, "/social")} close={() => setMoreOpen(false)} />
            <NavLink to="/predict" label="Predictions" icon={LineChart} on={tabOn(pathname, "/predict")} close={() => setMoreOpen(false)} />
            <NavLink to="/collect" label="Collectibles" icon={Hexagon} on={tabOn(pathname, "/collect")} close={() => setMoreOpen(false)} />
            <p className="px-3 pt-3 pb-1 text-[10px] tracking-[0.14em] text-white/35 uppercase">Markets</p>
            <button type="button" onClick={() => setTradeBooks((open) => !open)} className="flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-semibold">
              Trading books
              <span className="text-white/40">{tradeBooks ? "–" : "+"}</span>
            </button>
            {tradeBooks
              ? BOOKS.map((t) => {
                  const on = t.search.market
                    ? pathname.startsWith("/invest") && here.market === t.search.market
                    : pathname.startsWith("/invest") && here.desk === t.search.desk && !here.market;
                  return <NavLink key={t.label} to={t.to} search={t.search} label={t.label} icon={LineChart} on={on} close={() => setMoreOpen(false)} />;
                })
              : null}
            <NavLink to="/wire" label="Wire" icon={Radar} on={tabOn(pathname, "/wire")} close={() => setMoreOpen(false)} />
            <NavLink to="/news" label="News" icon={Newspaper} on={tabOn(pathname, "/news")} close={() => setMoreOpen(false)} />
            <NavLink to="/invest" search={{ desk: "nft" }} label="NFTs" icon={Hexagon} on={pathname.startsWith("/invest") && here.desk === "nft"} close={() => setMoreOpen(false)} />
            <NavLink to="/market" label="Crypto TV" icon={Tv} on={tabOn(pathname, "/market")} close={() => setMoreOpen(false)} />
            <p className="px-3 pt-3 pb-1 text-[10px] tracking-[0.14em] text-subtle uppercase">More</p>
            {MORE.filter((t) => t.to !== "/ledger" && t.to !== "/finance").map((t) => (
              <NavLink key={t.to} to={t.to} label={t.label} icon={t.icon} on={tabOn(pathname, t.to)} close={() => setMoreOpen(false)} />
            ))}
              </div>
            </div>,
            document.body,
          )
        : null}
      <div className="glass-dark fixed inset-x-0 bottom-0 z-40 rounded-none border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="flex items-center gap-2 px-3 pt-2">
        <button
          type="button"
          onClick={() => setWalletsOpen(true)}
          className="gloss-yellow flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full px-3"
        >
          <WalletMark id={walletSeat.id} size={26} />
          <span className="min-w-0">
            <span className="block text-[10px] leading-none tracking-[0.14em] uppercase">{walletSeat.name}</span>
            <span className="block truncate text-sm font-semibold">{shownAddr ? `${shownAddr.slice(0, 4)}…${shownAddr.slice(-4)}` : "Connect"}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            void connectWallet("metamask")
              .then((got) => {
                const linkedNow = linkChain(got.address, "MetaMask", "evm");
                if (!linkedNow.ok && linkedNow.error !== "Already linked.") toast.error(linkedNow.error || "MetaMask did not stay.");
              })
              .catch((e) => toast.error(e instanceof Error ? e.message : "MetaMask did not connect."));
          }}
          className="glass flex size-10 shrink-0 flex-col items-center justify-center rounded-full text-[10px] font-semibold"
        >
          <WalletMark id="metamask" size={20} />
          {maskLink ? maskLink.address.slice(0, 4) : "Mask"}
        </button>
        <ReclaimButton />
      </div>
      <nav className="grid h-11 grid-cols-6 px-1">
        <NavLink to="/" label="Home" icon={LayoutGrid} on={tabOn(pathname, "/")} dock />
        <NavLink to="/private" label="Bearer" icon={KeyRound} on={tabOn(pathname, "/private")} dock />
        <NavLink to="/invest" label="Trade" icon={LineChart} on={tabOn(pathname, "/invest")} dock />
        <NavLink to="/vault" label="Portfolio" icon={Lock} on={tabOn(pathname, "/vault")} dock />
        <NavLink to="/agents" label="Agents" icon={Bot} on={tabOn(pathname, "/agents")} dock />
        <button
          type="button"
          onClick={() => { moreAt.current = Date.now(); setMoreOpen((v) => !v); }}
          className={cn("flex h-11 w-full flex-col items-center justify-center gap-0.5 text-[10px]", moreOpen || tabOn(pathname, "/more") ? "font-medium text-white" : "text-white/55")}
        >
          <Menu className={cn("size-4", moreOpen || tabOn(pathname, "/more") ? "text-accent" : "")} strokeWidth={1.75} />
          More
        </button>
      </nav>
      </div>
      {walletsOpen && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-end bg-black/70" role="dialog" onClick={() => setWalletsOpen(false)}>
              <div className="max-h-[86vh] w-full overflow-auto px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" onClick={(event) => event.stopPropagation()}>
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" />
                <WalletPicker onPicked={() => setWalletsOpen(false)} />
              </div>
            </div>,
            document.body,
          )
        : null}
      <FundSheet />
      <ArticleHost />
      <MiniSenda pathname={pathname} />
      {notices ? <TradeNotices owner={owner} fills={fills} onClose={() => setNotices(false)} /> : null}
    </div>
    </ReclaimHost>
  );
}

function BookStrip({ pathname }: { pathname: string }) {
  const here = useRouterState({ select: (s) => s.location.search as { desk?: string; market?: string } });
  const tabs = [{ to: "/invest" as const, label: "All", search: undefined as { desk: string; market?: string } | undefined }, ...BOOKS];
  return (
    <div className="flex gap-1 overflow-x-auto px-3 pt-3 lg:px-4">
      {tabs.map((tab) => {
        const on = tab.search?.market
          ? pathname.startsWith("/invest") && here.market === tab.search.market
          : tab.search?.desk
            ? pathname.startsWith("/invest") && here.desk === tab.search.desk && !here.market
            : tab.to === "/invest"
              ? pathname === "/invest" && !here.desk
              : tabOn(pathname, tab.to);
        return (
          <Link
            key={tab.label}
            to={tab.to}
            search={tab.search}
            className={cn("shrink-0 rounded-full px-3 py-2 text-xs font-semibold", on ? "bg-white text-black" : "bg-white/10 text-white/70")}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}

function NavLink({
  to,
  label,
  icon: Icon,
  on,
  quiet,
  compact,
  dock,
  close,
  search,
}: {
  to: "/" | "/pre" | "/xstocks" | "/contracts" | "/invest" | "/wallet" | "/wallets" | "/vault" | "/social" | "/agents" | "/work" | "/payments" | "/payments/exchange" | "/cards" | "/make" | "/cover" | "/orders" | "/launch" | "/devnet" | "/zcash" | "/solana" | "/swap" | "/market" | "/radar" | "/wire" | "/news" | "/books" | "/docs" | "/changelog" | "/passport" | "/more" | "/private" | "/revolut" | "/phantom" | "/metamask" | "/backpack" | "/chat" | "/esim" | "/pay" | "/bridge" | "/ledger" | "/finance" | "/tickets" | "/shield" | "/pro" | "/feedback" | "/notes" | "/collect" | "/predict";
  label: string;
  icon: typeof LayoutGrid;
  on: boolean;
  quiet?: boolean;
  compact?: boolean;
  dock?: boolean;
  close?: () => void;
  search?: { desk: string; market?: string };
}) {
  const vault = to === "/vault";
  return (
    <Link
      to={to}
      search={search ?? (to === "/cards" ? { spend: 0 } : undefined)}
      title={label}
      onClick={close}
      className={cn(
        "flex items-center rounded-xl text-sm leading-none",
        dock ? "h-11 w-full flex-col justify-center gap-0.5 text-[10px]" : "min-h-11 gap-3 rounded-xl px-3",
        vault ? "font-semibold text-[#e6c15a]" : on && dock ? "font-medium text-white" : on ? "bg-white/10 font-medium text-white" : dock ? "text-white/55" : "text-white/75",
      )}
    >
      <Icon className={cn("size-4 shrink-0", vault ? "text-[#e6c15a]" : on ? "text-accent" : "")} strokeWidth={1.75} />
      {compact && !dock ? <span className="sr-only">{label}</span> : label}
    </Link>
  );
}

let tapeAt = 0;
let tapeFlight: ReturnType<typeof loadPulse> | null = null;

function shellTape() {
  if (tapeFlight && Date.now() - tapeAt < 15_000) return tapeFlight;
  tapeAt = Date.now();
  const started = tapeAt;
  tapeFlight = loadPulse()
    .then((row) => {
      notePace("tape", Date.now() - started);
      return row;
    })
    .catch((error) => {
      tapeFlight = null;
      throw error;
    });
  return tapeFlight;
}

function RailMoney({ owner, cash }: { owner: string; cash: number }) {
  const [pic, setPic] = useState<Picture | null>(null);
  useEffect(() => {
    let live = true;
    const pull = () => {
      const paint = (chain: { sol: number; tokens: Array<{ mint: string; ui: number; symbol?: string }> }, tape: Parameters<typeof buildPicture>[0]["tape"], house: Parameters<typeof buildPicture>[0]["house"]) => {
        if (!live) return;
        setPic(buildPicture({
          owner,
          sol: chain.sol,
          tokens: chain.tokens.map((t) => ({ mint: t.mint, ui: t.ui, symbol: t.symbol })),
          tape,
          cash,
          house,
        }));
      };
      const chainP = owner
        ? readChain(owner)
        : Promise.resolve({ sol: 0, tokens: [] as Array<{ mint: string; ui: number; symbol: string }> });
      void chainP.then((chain) => paint(chain, [], null)).catch(() => undefined);
      void Promise.all([
        chainP,
        shellTape().catch(() => ({ rows: [] })),
        loadClearing().catch(() => null),
      ]).then(async ([chain, pulse, house]) => {
        paint(chain, pulse.rows, house);
        const tape = await quoteHeld(chain.tokens.map((t) => t.mint), pulse.rows).catch(() => pulse.rows);
        paint(chain, tape, house);
      }).catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 20_000);
    const stop = onTrades(pull);
    return () => {
      live = false;
      window.clearInterval(id);
      stop();
    };
  }, [owner, cash]);
  const agent = listWorkers().find((row) => row.coffer?.address === owner);
  const row = pic || { total: 0, sol: 0, usdc: 0, phantomCash: 0, solUsd: 0, cash: 0, companies: 0, crypto: 0, listed: 0, posted: 0, lines: [] as Picture["lines"], open: [] as Array<{ id: string; label: string; usd: number }> };
  return (
    <div className="mb-2 rounded-lg bg-bg px-2.5 py-2">
      <p className="text-[10px] text-subtle">{agent ? agent.name : "Your money"}</p>
      <p className="font-mono text-lg tabular-nums tracking-tight">{pic ? `$${row.total.toFixed(2)}` : owner ? "…" : "$0.00"}</p>
      <ul className="mt-1 space-y-0.5 font-mono text-[10px] text-subtle">
        <li className="flex justify-between gap-2"><span>USDC</span><span>${row.usdc.toFixed(2)}</span></li>
        <li className="flex justify-between gap-2"><span>CASH</span><span>${row.phantomCash.toFixed(2)}</span></li>
        <li className="flex justify-between gap-2"><span>SOL</span><span>{row.sol > 0 ? row.sol.toFixed(4) : "0"}{row.solUsd > 0 ? ` · $${row.solUsd.toFixed(2)}` : ""}</span></li>
        {row.lines.slice(0, 8).map((line) => (
          <li key={line.symbol} className="flex justify-between gap-2"><span>{line.symbol}</span><span>{line.usd > 0 ? `$${line.usd.toFixed(2)}` : line.ui.toFixed(4)}</span></li>
        ))}
      </ul>
      {row.open.slice(0, 3).map((line) => (
        <p key={line.id} className="mt-1 truncate font-mono text-[10px] text-fg">{line.label} ${line.usd.toFixed(2)}</p>
      ))}
    </div>
  );
}

function ChainChip({ owner, cash }: { owner: string; cash: number }) {
  const [pic, setPic] = useState<Picture | null>(null);
  useEffect(() => {
    if (!owner) {
      setPic(null);
      return;
    }
    let live = true;
    const pull = () => {
      Promise.all([
        readChain(owner),
        shellTape().catch(() => ({ rows: [] })),
      ]).then(async ([chain, pulse]) => {
        if (!live) return;
        const tape = await quoteHeld(chain.tokens.map((t) => t.mint), pulse.rows).catch(() => pulse.rows);
        if (!live) return;
        setPic(buildPicture({
          owner,
          sol: chain.sol,
          tokens: chain.tokens.map((t) => ({ mint: t.mint, ui: t.ui, symbol: t.symbol })),
          tape,
          cash,
          house: null,
        }));
      }).catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 20_000);
    const stop = onTrades(pull);
    return () => {
      live = false;
      window.clearInterval(id);
      stop();
    };
  }, [owner, cash]);
  const total = pic?.total ?? 0;
  const chain = Math.max(0, total - (pic?.cash ?? 0));
  const sol = pic?.sol ?? 0;
  const book = pic?.cash ?? 0;
  return (
    <Link to="/vault" className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#050508] px-4 py-1.5">
      <p className="font-mono text-sm tabular-nums">{owner ? (pic ? `$${chain.toFixed(2)}` : "…") : "Your money"}</p>
      <p className="truncate font-mono text-[11px] text-subtle">
        {owner
          ? `${sol.toFixed(3)} SOL · Wallet $${(pic?.usdc ?? 0).toFixed(2)} · Book $${book.toFixed(2)}`
          : "Not connected"}
      </p>
    </Link>
  );
}

function TradeNotices({ owner, fills, onClose }: { owner: string; fills: TradeFill[]; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-start sm:pt-16">
      <button type="button" className="absolute inset-0" aria-label="Close notices" onClick={onClose} />
      <section className="glass-sheet relative m-3 w-full max-w-md rounded-[28px] p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Signed here</h2>
          <button type="button" onClick={onClose} className="min-h-9 rounded-full px-3 text-sm text-white/60">Close</button>
        </div>
        <p className="mt-1 text-sm text-white/50">A trade you sign opens the confirmation, then stays in this list on this browser.</p>
        <ul className="mt-3 max-h-64 divide-y divide-white/10 overflow-y-auto">
          {fills.slice(0, 8).map((row) => (
            <li key={row.signature} className="py-2">
              <button type="button" onClick={() => { showReceipt(row); onClose(); }} className="flex w-full items-baseline justify-between gap-3 text-left">
                <span className="block text-sm font-semibold">{row.title || `${row.side === "sell" ? "Sold" : row.side === "send" ? "Sent" : "Bought"} ${row.symbol}`}</span>
                <span className="font-mono text-sm">${row.usd.toFixed(2)}</span>
              </button>
              <a href={solscanTx(row.signature)} target="_blank" rel="noreferrer" className="mt-1 block truncate font-mono text-[11px] text-[#c6f56a] underline">{solscanTx(row.signature)}</a>
            </li>
          ))}
          {fills.length === 0 ? <li className="py-4 text-sm text-white/45">Nothing signed in this browser yet.</li> : null}
        </ul>
        <div className="mt-3">
          <TransactionRecovery owner={owner} />
        </div>
      </section>
    </div>
  );
}
