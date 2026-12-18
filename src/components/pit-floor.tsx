import { installSendBuffer } from "@/lib/buffer-polyfill";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ChainBook } from "@/components/chain-book";
import { ProgramDesk } from "@/components/program-desk";
import { PassportBar } from "@/components/passport-bar";
import { FillButton } from "@/components/fill-button";
import { CurveDesk } from "@/components/curve-desk";
import { AddMoneyScreen } from "@/components/add-money";
import { BasketDesk } from "@/components/basket-desk";
import { BasketsDesk } from "@/components/baskets-desk";
import { EcosystemDesk } from "@/components/ecosystem-desk";
import { LaunchDesk } from "@/components/launch-desk";
import { LendDesk } from "@/components/lend-desk";
import { PerpDesk } from "@/components/perp-desk";
import { RadarDesk } from "@/components/radar-desk";
import { NftRail } from "@/components/nft-rail";
import { OptionChain } from "@/components/option-chain";
import { PrintChart } from "@/components/print-chart";
import { CoverDesk } from "@/components/cover-desk";
import { FuturesDesk } from "@/components/futures-desk";
import { TradeTerminal } from "@/components/backpack-desk";
import { HedgeMount } from "@/components/trade-mounts";
import { type DeskMode } from "@/components/watchlist";
import { HlTicket } from "@/components/hl-ticket";
import { KalshiTape } from "@/components/kalshi-tape";
import { SlabDesk } from "@/components/slab-desk";
import { PrivateDesk } from "@/components/private-desk";
import { OfferingBook } from "@/components/offering-book";
import { OstiumBook } from "@/components/ostium-book";
import { PairBook } from "@/components/pair-book";
import { PhoenixDesk } from "@/components/phoenix-desk";
import { SmartScreen } from "@/components/smart-screen";
import { Terminal } from "@/components/terminal";
import { TradeBoard, type BookId } from "@/components/trade-board";
import { ConvictionDesk } from "@/components/conviction-desk";
import { StackDesk } from "@/components/stack-desk";
import { SolanaFloor } from "@/components/solana-floor";
import { applyHouseDrop, loadHouseBook, markHouse, saveHouseBook, type HouseBook } from "@/lib/house-paper";
import { openChainCover } from "@/lib/cover-chain";
import { connectPhantom, readChain } from "@/lib/phantom";
import type { Side } from "@/lib/lmsr";
import { chainFor, formatStrike, type OptContract, type OptTenor } from "@/lib/option-chain";
import { settleOptions } from "@/lib/option-book";
import { getHouse, HOUSE_FALLBACK, formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

installSendBuffer();

function OpenBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: "/bridge" });
  }, [navigate]);
  return (
    <Link to="/bridge" className="mx-3 mt-4 block rounded-2xl border border-white/10 px-4 py-4 text-sm font-semibold">
      Bridge is its own tab.
    </Link>
  );
}

function Dollars({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="block px-1 pb-3">
      <span className="text-xs font-medium text-subtle">Dollars</span>
      <input
        inputMode="decimal"
        value={value ? String(value) : ""}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        placeholder="0"
        className="mt-1 min-h-12 w-full rounded-full border border-white/10 bg-black/40 px-4 font-mono text-lg tabular-nums outline-none"
      />
    </label>
  );
}

export function PitFloor({
  frozen,
  chips,
  onBuyIn,
  onTrade,
  onCredit,
  onDebit,
  start,
  find,
  lane,
  focus,
  market,
}: {
  frozen: boolean;
  chips: number;
  start?: DeskMode;
  find?: string;
  lane?: "solana";
  focus?: "private";
  market?: BookId;
  onBuyIn: () => Promise<{ ok: boolean; error?: string }>;
  onTrade: (
    marketId: string,
    side: Side,
    spend: number,
  ) => Promise<{ ok: boolean; error?: string; cost?: number; shares?: number }>;
  onCredit: (amount: number, ref: string) => Promise<{ ok: boolean; error?: string }>;
  onDebit: (amount: number, ref: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [desk, setDesk] = useState<DeskMode>(start ?? "tape");
  useEffect(() => {
    if (start) setDesk(start);
  }, [start]);
  const [armed, setArmed] = useState(0);
  const [house, setHouse] = useState<HouseListing[]>(HOUSE_FALLBACK);
  const [book, setBook] = useState<HouseBook>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [tenor, setTenor] = useState<OptTenor>("1d");
  const [underId, setUnderId] = useState<string | null>(null);
  const [ticketSide, setTicketSide] = useState<"buy" | "sell">("buy");
  const [walletLine, setWalletLine] = useState("");
  const linked = useWallet().w.links.find((l) => l.kind === "phantom" || l.kind === "solana");

  useEffect(() => {
    setBook(loadHouseBook());
  }, []);

  useEffect(() => {
    if (!linked) {
      setWalletLine("");
      return;
    }
    let live = true;
    readChain(linked.address)
      .then((s) => {
        if (!live) return;
        const usdc = s.tokens.find((t) => t.symbol === "USDC")?.ui ?? 0;
        setWalletLine(`${s.sol.toLocaleString("en-US", { maximumFractionDigits: 4 })} SOL · ${usdc.toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC`);
      })
      .catch(() => live && setWalletLine("Could not read the wallet."));
    return () => {
      live = false;
    };
  }, [linked?.address]);

  useEffect(() => {
    let cancelled = false;
    const pull = () =>
      getHouse()
        .then((rows) => {
          if (cancelled || !rows.length) return;
          setHouse(rows);
          setUnderId((cur) => cur ?? rows.find((r) => r.venue === "prestocks")?.id ?? rows[0]?.id ?? null);
          const prices = Object.fromEntries(rows.map((r) => [r.id, r.last]));
          const settled = settleOptions(prices);
          for (const t of settled) {
            if (t.pnl > 0) void onCredit(t.pnl + t.spend, t.id);
            else if (t.pnl === 0) void onCredit(t.spend, t.id);
            toast(
              t.pnl > 0
                ? `${t.symbol} ${t.kind} paid`
                : t.pnl < 0
                  ? `${t.symbol} ${t.kind} expired`
                  : `${t.symbol} push`,
            );
          }
        })
        .catch(() => {
          /* keep last */
        });
    void pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [onCredit]);

  const pre = useMemo(() => house.filter((r) => r.venue === "prestocks"), [house]);
  const under = pre.find((h) => h.id === underId) ?? pre[0] ?? null;
  const cost = pre.reduce((s, r) => s + (book[r.id]?.cost ?? 0), 0);
  const mtm = pre.reduce((s, r) => s + markHouse(book[r.id], r.last), 0);
  const pnl = mtm - cost;
  const busy = Boolean(busyKey);

  async function ensureStack(spend: number): Promise<boolean> {
    if (frozen) {
      toast.error("Book is frozen.");
      return false;
    }
    if (!(spend > 0)) {
      toast.error("Enter dollars.");
      return false;
    }
    if (chips >= spend) return true;
    toast.error("Not enough cash.");
    setAddOpen(true);
    return false;
  }

  async function dropHouse(stock: HouseListing, side: Side) {
    const spend = armed;
    setBusyKey(`${stock.id}:${side}`);
    try {
      if (!(await ensureStack(spend))) return;
      const res = await onTrade(stock.id, side, spend);
      if (!res.ok) {
        toast.error(res.error ?? "Fill rejected.");
        return;
      }
      const next = applyHouseDrop(loadHouseBook(), stock.id, side, spend, stock.last);
      saveHouseBook(next);
      setBook(next);
      toast.success(`${side === "yes" ? "Bought" : "Sold"} ${stock.symbol} · $${spend}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not fill.");
    } finally {
      setBusyKey(null);
    }
  }

  async function liftOpt(c: OptContract) {
    const spend = armed;
    const stock = pre.find((h) => h.id === c.underlyingId);
    setBusyKey(c.id);
    try {
      if (!(spend > 0)) throw new Error("Enter the size. The premium is a slice of it.");
      if (!stock) throw new Error("That name is not on the book.");
      const owner = await connectPhantom();
      const premium = Math.max(1, Math.round(spend * c.ask));
      const row = await openChainCover({
        owner,
        kind: c.kind === "put" ? "drop" : "life",
        title: `${c.symbol} ${c.kind} ${formatStrike(c.strike)}`,
        symbol: stock.symbol,
        mint: stock.mint,
        strike: c.strike,
        cover: spend,
        premium,
        days: c.tenor === "7d" ? 7 : 1,
      });
      toast.success(`Premium signed. ${row.sig.slice(0, 8)}… Settle it on Cover.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The premium did not send.");
    } finally {
      setBusyKey(null);
    }
  }

  const desks = [
    ["tape", "All"],
    ["hl", "Long / short"],
    ["spot", "Terminal"],
    ["xstock", "Stocks"],
    ["pre", "Pre-IPO"],
    ["kalshi", "Predict"],
    ["poly", "Polymarket"],
    ["perps", "Jupiter perps"],
    ["world", "FX & metals"],
    ["comms", "Commodities"],
    ["options", "Options"],
    ["stack", "Stack"],
    ["vow", "Conviction"],
    ["slabs", "Slabs"],
    ["private", "Private"],
    ["baskets", "Baskets"],
    ["ostium", "Ostium"],
    ["bridge", "Bridge"],
    ["vault", "Solana"],
    ["phoenix", "Phoenix"],
    ["pairs", "Pairs"],
    ["offers", "All books"],
    ["prog", "Programs"],
    ["book", "Protect"],
    ["basket", "Index"],
    ["lend", "Rates"],
    ["minty", "Launch"],
    ["curve", "Curve"],
    ["wrap", "Radar"],
    ["eco", "Rails"],
    ["futures", "Futures"],
    ["loans", "Loans"],
    ["hedge", "Hedge"],
    ["cover", "Cover"],
    ["smart", "Smart"],
    ["term", "Shares"],
  ] as const;
  const shown = desks;
  const CHART_DESK = new Set(["tape", "spot", "xstock", "pre", "world", "comms", "poly"]);
  const about: Record<string, string> = {
    tape: "Every coin, xStock, and PreStock Jupiter can price. The chart, the 24h volume, and the ticket are on the name. You sign.",
    nft: "Magic Eden floors on Solana. Tensor still wants a key. A buy signs on the marketplace.",
    spot: "The chart and the ticket. You sign the swap, now or for an open mission.",
    xstock: "Listed shares as tokens. The quote is checked before you sign.",
    pre: "Private names. One book. You sign the swap.",
    kalshi: "Yes or no. A Solana outcome can sign in Phantom. The Kalshi ladder is public.",
    poly: "Polymarket prices and their public ladder. The trade stays on their site.",
    perps: "Jupiter perps on SOL, ETH, and BTC. The margin is USDC on Solana. You sign.",
    hl: "Long or short, no expiry. Crypto, stocks, private companies, gold, FX, and indexes. A share price and a valuation are different books. Hyperliquid clears it. You can lose the margin.",
    world: "Gold, silver, FX, and indexes. The quote is the live book.",
    comms: "Oil and the other commodities, from the same list.",
    options: "A call or a put. The premium is what you sign.",
    stack: "Senda prices the option. Jupiter swaps. Kamino lends. Twenty more Solana rates sit under it.",
    vow: "Research, then a side and a size at the live mark. The reward is the move your way, and it grows only while that research stands. A wrong mark pays nothing.",
    slabs: "Graded cards. USDC. You sign.",
    private: "A private answer. Senda signs it. You verify it.",
    basket: "An equal pack of PreStocks. Each leg is a swap you sign.",
    baskets: "One receipt across the universes. Carry is a published rate. The program does not hold the tokens.",
    term: "Backpack shares Jupiter verifies, and the PreStock pool by real depth. You sign the swap.",
    smart: "Direct against routed. The cheaper lane is the one that pays more token. Senda fee is zero.",
    bridge: "Move USDC to another chain. The source wallet signs.",
    vault: "What this Solana address holds.",
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-white/10 bg-[#07070f] px-3 py-1.5">
        <div className="flex flex-nowrap gap-1 overflow-x-auto">
          {shown.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDesk(id)}
              className={cn("min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold", desk === id ? "gloss-yellow" : "glass-dark text-white/80")}
            >
              {label}
            </button>
          ))}
        </div>
        {about[desk] && !CHART_DESK.has(desk) ? <p className="mt-2 text-[13px] leading-snug text-white/55">{about[desk]}</p> : null}
      </div>
    <main className={cn("min-h-0 flex-1", CHART_DESK.has(desk) ? "mx-2 mt-1 mb-2" : "m-3")}>
      {addOpen ? <AddMoneyScreen onClose={() => setAddOpen(false)} /> : null}
      <div className="min-h-0 rounded-[22px] border border-white/10 bg-[#10131c]">

      {desk === "term" ? <TradeTerminal names={pre} /> : null}
      {desk === "spot" || desk === "tape" || desk === "xstock" || desk === "pre" || desk === "world" || desk === "comms" || desk === "poly" ? (lane === "solana" && desk === "spot" ? <SolanaFloor house={pre} /> : <TradeBoard find={find} focus={desk === "tape" ? "Crypto" : desk === "xstock" ? "Listed" : desk === "pre" ? "PreStocks" : desk === "world" ? "Metals" : desk === "comms" ? "Commodities" : desk === "poly" ? "Predict" : market} />) : null}
      {desk === "smart" ? <SmartScreen /> : null}
      {desk === "prog" ? <ProgramDesk /> : null}
      {desk === "vault" ? (
        <div className="space-y-3 p-3">
          <PassportBar />
          <ChainBook />
        </div>
      ) : null}
      {desk === "minty" ? <LaunchDesk /> : null}
      {desk === "curve" ? <CurveDesk /> : null}
      {desk === "perps" ? <PerpDesk /> : null}
      {desk === "basket" ? <BasketDesk house={pre} cash={chips} onDebit={onDebit} /> : null}
      {desk === "baskets" ? <BasketsDesk /> : null}
      {desk === "lend" ? <LendDesk house={pre} onCredit={onCredit} onDebit={onDebit} /> : null}

      {desk === "book" ? <MarketStream house={pre} cash={chips} onDebit={onDebit} onCredit={onCredit} /> : null}
      {desk === "wrap" ? <RadarDesk house={pre} /> : null}
      {desk === "nft" ? <NftRail /> : null}
      {desk === "eco" ? <EcosystemDesk house={pre} /> : null}
      {desk === "futures" ? <FuturesDesk names={pre} /> : null}
      {desk === "loans" ? (
        <p className="px-3 py-6 text-sm text-white/60">
          Kamino and Aave sign from Vault. <a href="/vault/loans" className="text-[#e6c15a]">Open loans</a>
        </p>
      ) : null}
      {desk === "bridge" ? <OpenBridge /> : null}
      {desk === "hedge" ? <HedgeMount /> : null}
      {desk === "cover" ? <CoverDesk names={pre} /> : null}
      {desk === "ostium" ? <OstiumBook /> : null}
      {desk === "hl" ? <HlTicket start={focus === "private" ? "private" : "all"} /> : null}
      {desk === "phoenix" ? <PhoenixDesk /> : null}
      {desk === "pairs" ? <PairBook /> : null}
      {desk === "kalshi" ? <KalshiTape /> : null}
      {desk === "slabs" ? <SlabDesk /> : null}
      {desk === "private" ? <PrivateDesk /> : null}
      {desk === "offers" ? <OfferingBook /> : null}

      {desk === "stack" ? <StackDesk /> : null}
      {desk === "vow" ? <ConvictionDesk /> : null}
      {desk === "options" ? (
        <>
          <div className="flex gap-1 overflow-x-auto px-3 py-3">
            {house
              .filter((r) => r.venue === "prestocks")
              .map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setUnderId(r.id)}
                  className={cn(
                    "min-h-10 shrink-0 rounded-full px-3 text-sm font-medium",
                    under?.id === r.id ? "bg-accent text-accent-fg" : "bg-black/40 text-muted",
                  )}
                >
                  {r.symbol}
                </button>
              ))}
          </div>
          <div className="grid items-start gap-3 px-3 pb-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
            <div>
              {under ? <PrintChart mint={under.mint} symbol={under.symbol} className="h-[360px]" /> : null}
              {under ? (
                <div className="px-1 pt-3">
                  <p className="text-sm text-muted">
                    {under.symbol} last {formatUsd(under.last)} · mark {formatUsd(under.mark)}. The chain is priced off last. A put is insurance on it.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <FillButton
                      mint={under.mint}
                      usd={10}
                      price={under.last}
                      label={`Buy $10 ${under.symbol}`}
                      className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg"
                    />
                    <Link
                      to="/wallet"
                      search={{ buy: under.symbol }}
                      className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold"
                    >
                      Pay with SOL
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        const put = chainFor(under, tenor).find((c) => c.atm && c.kind === "put");
                        if (put) void liftOpt(put);
                      }}
                      className="min-h-11 rounded-full border border-white/15 px-4 text-sm font-semibold"
                    >
                      Insure last
                    </button>
                  </div>
                  <div className="pt-3">
                    <Dollars value={armed} onChange={setArmed} />
                  </div>
                </div>
              ) : null}
            </div>
            <OptionChain
              stock={under?.venue === "prestocks" ? under : house.find((h) => h.venue === "prestocks") ?? under}
              tenor={tenor}
              onTenor={setTenor}
              busy={busy}
              onBuy={(c) => void liftOpt(c)}
            />
          </div>
        </>
      ) : null}
      </div>
    </main>
    </div>
  );
}

function SpotQuotes({ house, openSolana }: { house: HouseListing[]; openSolana?: boolean }) {
  const [lane, setLane] = useState<"trade" | "solana">(openSolana ? "solana" : "trade");
  if (lane === "solana") return <SolanaFloor house={house} />;
  return <Terminal lane={lane} onLane={setLane} />;
}
