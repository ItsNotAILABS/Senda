import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { LiveChart } from "@/components/price-chart";
import { TabLead } from "@/components/tab-lead";
import { readChain, type ChainWallet } from "@/lib/phantom";
import { markHolds, SOL_MINT, type HoldMark } from "@/lib/hold-marks";
import { listFills } from "@/lib/account-book";
import { MarkFace } from "@/components/holding-cards";
import { MarginBook } from "@/components/fdv-desk";
import { setSpendCap, spendCap } from "@/lib/spend-cap";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";
import { liveSeats, watchAccount, armAccount, chosenAccount, type LiveSeat } from "@/lib/wallets";
import { loadPro, savePro, PRO_TERMS, type ProState } from "@/lib/pro-desk";
import { VaultParkPanel } from "@/components/vault-park-panel";
import { clearFolioMint, dropFolio, loadFolios, makeFolio, placeFolio, type Folio } from "@/lib/folios";

type Position = {
  mint: string;
  symbol: string;
  name: string;
  tokens: number;
  last: number;
  value: number;
  premium: number | null;
  change: number | null;
  icon: string;
};

function bookUsd(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function tokenQty(n: number): string {
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function asPct(n: number) {
  return Math.abs(n) <= 2 ? n * 100 : n;
}

function holdUsd(n: number) {
  if (!(n > 0)) return "$0.00";
  if (n >= 100) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(4)}`;
}

function positionsOf(names: HouseListing[], chain: ChainWallet | null, marks: Record<string, HoldMark>): Position[] {
  if (!chain) return [];
  const byMint = new Map<string, HouseListing>();
  for (const n of names) if (n.mint && !byMint.has(n.mint)) byMint.set(n.mint, n);
  const rows: Position[] = [];
  if (chain.sol > 0) {
    const mark = marks[SOL_MINT];
    const last = mark?.usd || 0;
    rows.push({
      mint: SOL_MINT,
      symbol: "SOL",
      name: "Solana",
      tokens: chain.sol,
      last,
      value: chain.sol * last,
      premium: null,
      change: mark ? mark.chg : null,
      icon: mark?.icon || "",
    });
  }
  for (const token of chain.tokens) {
    if (!(token.ui > 0)) continue;
    const known = byMint.get(token.mint);
    const mark = marks[token.mint];
    const stable = token.symbol === "USDC" || token.symbol === "USDT";
    const last = mark?.usd || known?.last || (stable ? 1 : 0);
    rows.push({
      mint: token.mint,
      symbol: mark?.symbol || known?.symbol || token.symbol,
      name: mark?.name || known?.name || token.symbol,
      tokens: token.ui,
      last,
      value: token.ui * last,
      premium: known?.premium ?? null,
      change: mark ? mark.chg : known?.change24h ?? null,
      icon: mark?.icon || "",
    });
  }
  rows.sort((a, b) => b.value - a.value || a.symbol.localeCompare(b.symbol));
  return rows;
}

export function VaultDesk({ names, view = "holdings" }: { names: HouseListing[]; view?: "holdings" | "sleeve" }) {
  const wallet = useWallet();
  const link = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana");
  const [snap, setSnap] = useState<{ owner: string; chain: ChainWallet } | null>(null);
  const [reading, setReading] = useState(false);
  const [tick, setTick] = useState(0);
  const [cap, setCap] = useState(100);
  const [marks, setMarks] = useState<Record<string, HoldMark>>({});
  const [seats, setSeats] = useState<LiveSeat[]>([]);
  const [chosen, setChosen] = useState("");
  const [pro, setPro] = useState<ProState | null>(null);
  const owner = chosen || link?.address || seats[0]?.address || "";
  const [openMint, setOpenMint] = useState("");
  const [dust, setDust] = useState(false);
  const [folios, setFolios] = useState<Folio[]>(() => loadFolios());
  const [folioName, setFolioName] = useState("");
  const chain = snap && snap.owner === owner ? snap.chain : null;
  const usdc = chain?.tokens.find((t) => t.symbol === "USDC")?.ui ?? 0;
  const rows = useMemo(() => positionsOf(names, chain, marks), [names, chain, marks]);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const day = rows.reduce((sum, row) => sum + (row.change == null ? 0 : row.value * (asPct(row.change) / 100)), 0);
  const waiting = Boolean(owner) && reading && !chain;
  const sleeve = view === "sleeve";

  useEffect(() => {
    setCap(spendCap());
    const pull = () => setFolios(loadFolios());
    window.addEventListener("senda-folios", pull);
    return () => window.removeEventListener("senda-folios", pull);
  }, []);
  useEffect(() => {
    setPro(loadPro());
    const pull = () => {
      setSeats(liveSeats());
      setChosen(chosenAccount());
    };
    pull();
    return watchAccount(pull);
  }, []);
  useEffect(() => {
    const timers: number[] = [];
    const on = () => {
      setTick((t) => t + 1);
      timers.push(window.setTimeout(() => setTick((t) => t + 1), 7000));
    };
    window.addEventListener("senda-account", on);
    return () => {
      window.removeEventListener("senda-account", on);
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);
  useEffect(() => {
    if (!owner) {
      setSnap(null);
      setReading(false);
      return;
    }
    let live = true;
    setReading(true);
    readChain(owner)
      .then((s) => {
        if (!live) return;
        setSnap({ owner, chain: s });
      })
      .catch(() => {
        if (!live) return;
        setSnap((cur) => (cur?.owner === owner ? cur : null));
      })
      .finally(() => {
        if (live) setReading(false);
      });
    return () => {
      live = false;
    };
  }, [owner, tick]);

  useEffect(() => {
    if (!chain) return;
    const ids = [SOL_MINT, ...chain.tokens.map((t) => t.mint)].slice(0, 48);
    let live = true;
    markHolds({ data: ids })
      .then((got) => live && setMarks(got))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [chain]);

  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <section className="glass-dark rounded-[28px] border border-white/10 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] tracking-[0.18em] text-white/40 uppercase">{sleeve ? "Park" : "Portfolio"}</p>
          <p className="font-mono text-[11px] text-white/35">{owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}` : "No wallet"}</p>
        </div>
        {seats.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {seats.map((row) => (
              <button
                key={row.address}
                type="button"
                onClick={() => {
                  armAccount(row.address);
                  setChosen(row.address);
                }}
                className={cn("rounded-2xl border px-3 py-2 text-left", owner === row.address ? "border-white/30 bg-white/15" : "border-white/10")}
              >
                <span className="block text-xs font-semibold">{row.name}</span>
                <span className="block font-mono text-[10px] text-white/40">{row.address.slice(0, 4)}…{row.address.slice(-4)}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-white/45">Connect a wallet. The book reads that address.</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/cards" className="inline-flex min-h-9 items-center rounded-full bg-white px-3 text-xs font-semibold text-black">Debit card</Link>
          <Link to="/agents" className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 text-xs font-semibold">
            {pro?.armed ? "Pro is on" : "Upgrade to Pro"}
          </Link>
        </div>
        {pro?.armed ? null : (
          <button
            type="button"
            onClick={() => {
              const next: ProState = { version: PRO_TERMS, acceptedAt: new Date().toISOString(), armed: true, maxTradeUsd: 5, maxImpact: 1 };
              savePro(next);
              setPro(next);
              toast.success("Pro is on. One Phantom signature still opens the grant. The agent then trades inside $5.");
            }}
            className="mt-3 text-left text-xs leading-relaxed text-white/45"
          >
            Pro does not hold the key. You sign the grant once. After that, the agent wallet can trade inside $5. The trading desk is under Agents.
          </button>
        )}
      </section>
      {sleeve ? <TabLead kicker="Park" title="A second address." accent="" line="Swaps and agents will not spend this address." live={["Phantom signs the park"]} coming={[]} /> : null}
      {sleeve ? null : (
      <>
      <Link to="/vault/lens" className="glass-dark flex items-center justify-between gap-3 rounded-[22px] px-4 py-3">
        <span>
          <span className="block text-sm font-semibold">Position</span>
          <span className="block text-xs text-muted">Bought, sold, and a 100% sell. Cost stays blank when this browser has no fill.</span>
        </span>
        <span className="text-accent">→</span>
      </Link>

      <section className="glass-dark rounded-[22px] p-5 lg:p-8">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Account</p>
        <p className="mt-2 font-mono text-5xl tabular-nums tracking-tight lg:text-6xl">{waiting ? "—" : bookUsd(total)}</p>
        <p className={cn("mt-2 font-mono text-sm tabular-nums", waiting || day === 0 ? "text-subtle" : day < 0 ? "text-down" : "text-up")}>
          {waiting ? "Reading the wallet…" : `${day >= 0 ? "+" : "−"}$${Math.abs(day).toFixed(2)} today`}
        </p>
        <p className="mt-1 font-mono text-[11px] tracking-[0.16em] text-subtle uppercase">Tokens × last print{owner ? ` · ${owner.slice(0, 4)}…${owner.slice(-4)}` : ""}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Stat k="Day move" v={waiting ? "—" : `${day >= 0 ? "+" : "−"}$${Math.abs(day).toFixed(2)}`} tone={waiting ? undefined : day < 0 ? "down" : "up"} />
          <Stat k="Cash" v={waiting ? "—" : formatUsd(usdc)} />
          <Stat k="SOL" v={chain ? `${chain.sol.toFixed(4)} SOL` : "—"} />
          <Stat k="Names" v={waiting ? "—" : String(rows.length)} />
        </div>
        {!waiting && total > 0 ? (
          <ul className="mt-4 flex flex-col gap-2">
            {rows.filter((row) => row.value > 0).slice(0, 5).map((row) => (
              <li key={row.mint}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-semibold">{row.symbol}</span>
                  <span className="font-mono tabular-nums">{formatUsd(row.value)}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[#d6ff3a]" style={{ width: `${Math.max(4, (row.value / total) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <Activity />
        <FolioBoard rows={rows} folios={folios} name={folioName} onName={setFolioName} onChange={setFolios} />
        <div className="mt-4">
          <MarginBook />
        </div>

        {!waiting && rows.length === 0 ? (
          <div className="mt-6">
            <p className="text-sm text-muted">{owner ? "This wallet is empty on this read." : "Connect a wallet. The book stays empty until it does."}</p>
            <Link to="/pre" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg">
              Open PreStocks
            </Link>
          </div>
        ) : null}

        {!waiting && rows.length > 0 ? (
          <div className="mt-4">
            {(() => {
              const listed = dust ? rows : rows.filter((row) => row.value >= 1);
              const picked = listed.find((row) => row.mint === openMint) ?? listed[0];
              const hidden = rows.length - listed.length;
              return (
                <>
                  {picked?.mint ? (
                    <div className="mb-3 overflow-hidden rounded-2xl bg-black/30 p-2">
                      <p className="px-1 text-sm font-semibold">{picked.symbol} · {formatUsd(picked.value)}</p>
                      <LiveChart compact mint={picked.mint} symbol={picked.symbol} live={picked.last} />
                    </div>
                  ) : null}
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {listed.map((row, index) => {
                      const on = (openMint || listed[0]?.mint) === row.mint;
                      const weight = total > 0 ? Math.round((row.value / total) * 100) : 0;
                      return (
                        <li
                          key={row.mint}
                          className="hold-card"
                          style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
                          draggable
                          onDragStart={(event) => event.dataTransfer.setData("text/plain", row.mint)}
                        >
                          <div className={cn("glass-dark rounded-[22px]", on && "ring-1 ring-[#d7e36a]/50")}>
                            <button type="button" onClick={() => setOpenMint(row.mint)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
                              <MarkFace icon={row.icon} symbol={row.symbol} mint={row.mint} size={40} />
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold">{row.symbol}</span>
                                <span className="block truncate text-[11px] text-subtle">{tokenQty(row.tokens)} · {weight}% of the book</span>
                              </span>
                              <span className="text-right">
                                <span className="block font-mono text-sm tabular-nums">{row.value > 0 ? formatUsd(row.value) : "$0.00"}</span>
                                <span className={cn("block font-mono text-[11px]", row.change == null ? "text-muted" : row.change >= 0 ? "text-up" : "text-down")}>
                                  {row.change == null ? formatPremium(row.premium) : `${row.change >= 0 ? "+" : ""}${asPct(row.change).toFixed(1)}%`}
                                </span>
                              </span>
                            </button>
                            <div className="flex flex-wrap gap-1 px-3 pb-3">
                              {on ? (
                                <>
                                  <Link
                                    to="/wallet/sell"
                                    onClick={() => {
                                      sessionStorage.setItem("senda.sell.mint", row.mint);
                                      sessionStorage.setItem("senda.sell.close", row.mint);
                                    }}
                                    className="inline-flex min-h-8 items-center rounded-full bg-white px-3 text-[11px] font-semibold text-black"
                                  >
                                    Close
                                  </Link>
                                  <Link to="/wallet" search={{ buy: row.symbol }} className="inline-flex min-h-8 items-center rounded-full bg-[#d7e36a] px-3 text-[11px] font-semibold text-black">
                                    Add
                                  </Link>
                                  {folios.map((folio) => (
                                    <button
                                      key={folio.id}
                                      type="button"
                                      onClick={() => {
                                        const next = placeFolio(folio.id, row.mint);
                                        setFolios(next.rows);
                                        if (next.error) toast.error(next.error);
                                      }}
                                      className="inline-flex min-h-8 items-center rounded-full border border-white/15 px-3 text-[11px] text-white/70"
                                    >
                                      {folio.name}
                                    </button>
                                  ))}
                                </>
                              ) : (
                                <span className="text-[11px] text-white/30">{weight}% · tap to trade</span>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {hidden > 0 || dust ? (
                    <button type="button" onClick={() => setDust((on) => !on)} className="mt-3 text-xs text-white/45">
                      {dust ? "Hide names under $1" : `${hidden} under $1`}
                    </button>
                  ) : null}
                </>
              );
            })()}
          </div>
        ) : null}
      </section>
      </>
      )}

      <VaultParkPanel />
      <section className="glass-dark rounded-[22px] p-5">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Personal</p>
        <h2 className="mt-1 text-2xl tracking-tight">Send cap</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">Agents can only send inside the cap. The park is not this wallet.</p>
        <div className="mt-4 max-w-xs rounded-2xl bg-black/30 px-4 py-4">
          <p className="text-xs text-subtle">Send cap</p>
          <p className="mt-1 font-mono text-3xl">${cap}</p>
          <div className="mt-3 flex gap-1">
            {[25, 100, 500].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCap(setSpendCap(n))}
                className={cn("min-h-10 flex-1 rounded-full border border-white/10 font-mono text-xs", cap === n ? "bg-[#d6ff3a] text-black" : "text-white/70")}
              >
                ${n}
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

function FolioBoard({
  rows,
  folios,
  name,
  onName,
  onChange,
}: {
  rows: Position[];
  folios: Folio[];
  name: string;
  onName: (value: string) => void;
  onChange: (rows: Folio[]) => void;
}) {
  return (
    <div className="mt-6">
      <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Portfolios</p>
      <p className="mt-1 text-sm text-white/45">Four names each. Drag a position onto one, or tap its name on the card. The numbers are only the names inside it.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onChange(makeFolio(name));
          onName("");
        }}
      >
        <input value={name} onChange={(event) => onName(event.target.value)} placeholder="Name it" className="min-h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-4 text-sm outline-none" />
        <button type="submit" className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Add</button>
      </form>
      <div className="mt-3 grid gap-2">
        {folios.map((folio) => {
          const held = folio.mints.map((mint) => rows.find((row) => row.mint === mint)).filter((row): row is Position => !!row);
          const value = held.reduce((sum, row) => sum + row.value, 0);
          const day = held.reduce((sum, row) => sum + (row.change == null ? 0 : row.value * (asPct(row.change) / 100)), 0);
          return (
            <section
              key={folio.id}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const mint = event.dataTransfer.getData("text/plain");
                if (!mint) return;
                const next = placeFolio(folio.id, mint);
                onChange(next.rows);
                if (next.error) toast.error(next.error);
              }}
              className="rounded-2xl border border-white/10 bg-black/20 p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{folio.name}</p>
                  <p className="font-mono text-[11px] text-white/40">{held.length}/4 · {formatUsd(value)} · {day >= 0 ? "+" : "−"}${Math.abs(day).toFixed(2)} today</p>
                </div>
                <button type="button" onClick={() => onChange(dropFolio(folio.id))} className="text-[11px] text-white/35">Remove</button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {Array.from({ length: 4 }, (_, index) => {
                  const row = held[index];
                  return row ? (
                    <button key={row.mint} type="button" onClick={() => onChange(clearFolioMint(folio.id, row.mint))} className="rounded-xl bg-white/5 px-2 py-2 text-left">
                      <span className="block text-xs font-semibold">{row.symbol}</span>
                      <span className="block font-mono text-[11px] text-white/45">{formatUsd(row.value)}</span>
                    </button>
                  ) : (
                    <div key={`empty-${index}`} className="rounded-xl border border-dashed border-white/10 px-2 py-2 text-[11px] text-white/25">Open</div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Stat({ k, v, tone }: { k: string; v: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-2xl bg-black/30 px-3 py-3">
      <p className="text-[10px] tracking-[0.14em] text-white/35 uppercase">{k}</p>
      <p className={cn("mt-1 font-mono text-sm", tone === "down" ? "text-down" : tone === "up" ? "text-up" : "")}>{v}</p>
    </div>
  );
}

function Activity() {
  const [rows, setRows] = useState(() => listFills());
  const [cap, setCap] = useState(12);
  useEffect(() => {
    const pull = () => setRows(listFills());
    pull();
    window.addEventListener("senda-account", pull);
    return () => window.removeEventListener("senda-account", pull);
  }, []);
  const buys = rows.filter((r) => r.side === "buy").length;
  const sells = rows.filter((r) => r.side === "sell").length;
  const sends = rows.filter((r) => r.side === "send").length;
  const net = rows.reduce((sum, r) => sum + (r.side === "sell" || r.side === "receive" ? r.usd : -r.usd), 0);
  return (
    <div className="mt-4">
      <div className="grid grid-cols-4 gap-2 text-center">
        <Stat k="Buys" v={String(buys)} />
        <Stat k="Sells" v={String(sells)} />
        <Stat k="Sends" v={String(sends)} />
        <Stat k="Net" v={`${net >= 0 ? "+" : "−"}$${Math.abs(net).toFixed(0)}`} />
      </div>
      <p className="mt-3 text-xs text-subtle">Transactions</p>
      {rows.length === 0 ? <p className="mt-1 text-sm text-muted">Nothing signed from this browser yet.</p> : null}
      <ul className="mt-1 divide-y divide-white/[0.06]">
        {rows.slice(0, cap).map((r) => (
          <li key={r.id} className="flex items-center justify-between py-2 text-sm">
            <span>
              <span className="font-semibold capitalize">{r.side}</span> {r.symbol}
              <span className="block text-[11px] text-subtle">{r.desk}</span>
            </span>
            <span className="font-mono">${r.usd.toFixed(2)}</span>
          </li>
        ))}
      </ul>
      {rows.length > cap ? (
        <button type="button" onClick={() => setCap((n) => n + 20)} className="mt-2 text-xs text-subtle">
          Show more
        </button>
      ) : null}
    </div>
  );
}
