import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { PasskeyCard } from "@/components/passkey-card";
import { FilmBand } from "@/components/film-band";
import { passkeyBlocks } from "@/lib/passkey";
import { LiveChart } from "@/components/price-chart";
import { TabLead } from "@/components/tab-lead";
import { liveSolAddress, readChain, type ChainWallet } from "@/lib/phantom";
import { markHolds, SOL_MINT, type HoldMark } from "@/lib/hold-marks";
import { listFills } from "@/lib/account-book";
import { MarkFace } from "@/components/holding-cards";
import { MarginBook } from "@/components/fdv-desk";
import { setSpendCap, spendCap } from "@/lib/spend-cap";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { CCYS, formatMoney, type Ccy } from "@/lib/wallet";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";
import { liveSeats, watchAccount, armAccount, chosenAccount, type LiveSeat } from "@/lib/wallets";
import { loadPro, savePro, PRO_TERMS, type ProState } from "@/lib/pro-desk";
import { VaultWallet } from "@/components/vault-wallet";
import { VaultParkPanel } from "@/components/vault-park-panel";
import { SpendLimit } from "@/components/spend-limit";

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

const BAR = ["#d7e36a", "#7d9a22", "#e7e2d6", "#c6a36a", "#3d6b4f", "#8fb89a"];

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
  const [name, setName] = useState("");
  const [ccy, setCcy] = useState<Ccy>("USD");
  const [marks, setMarks] = useState<Record<string, HoldMark>>({});
  const [seats, setSeats] = useState<LiveSeat[]>([]);
  const [chosen, setChosen] = useState("");
  const [pro, setPro] = useState<ProState | null>(null);
  const owner = chosen || link?.address || seats[0]?.address || "";
  const [openMint, setOpenMint] = useState("");
  const [pocket, setPocket] = useState("10");
  const chain = snap && snap.owner === owner ? snap.chain : null;
  const usdc = chain?.tokens.find((t) => t.symbol === "USDC")?.ui ?? 0;
  const rows = useMemo(() => positionsOf(names, chain, marks), [names, chain, marks]);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const day = rows.reduce((sum, row) => sum + (row.change == null ? 0 : row.value * (asPct(row.change) / 100)), 0);
  const waiting = Boolean(owner) && reading && !chain;
  const sleeve = view === "sleeve";

  useEffect(() => setCap(spendCap()), []);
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

  function needPasskey(): boolean {
    if (!passkeyBlocks()) return false;
    toast.error("Unlock with the passkey first. It approves this visit. It does not sign.");
    return true;
  }

  function intoVault(id: string) {
    if (needPasskey()) return;
    const r = wallet.vaultIn(id, Number(pocket));
    if (!r.ok) toast.error(r.error || "That did not move in.");
    else toast.success("Moved into the cash pocket.");
  }

  function outOfVault(id: string) {
    if (needPasskey()) return;
    const r = wallet.vaultOut(id, Number(pocket));
    if (!r.ok) toast.error(r.error || "That did not move out.");
    else toast.success("Moved back to cash.");
  }

  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <section className="glass-dark rounded-[28px] border border-white/10 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] tracking-[0.18em] text-white/40 uppercase">{sleeve ? "Park" : "Portfolio"}</p>
          <p className="font-mono text-[11px] text-white/35">{owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}` : "No wallet"}</p>
        </div>
        {seats.length ? (
          <div className="mt-3 flex gap-2 overflow-x-auto">
            {seats.map((row) => (
              <button
                key={row.address}
                type="button"
                onClick={() => {
                  armAccount(row.address);
                  setChosen(row.address);
                }}
                className={cn("shrink-0 rounded-2xl border px-3 py-2 text-left", owner === row.address ? "border-white/30 bg-white/15" : "border-white/10")}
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
          <Link to="/agents" hash="trade" className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 text-xs font-semibold">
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
      <Link to="/vault/lens" className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3">
        <span>
          <span className="block text-sm font-semibold">Position</span>
          <span className="block text-xs text-muted">Bought, sold, and a 100% sell. Cost stays blank when this browser has no fill.</span>
        </span>
        <span className="text-accent">→</span>
      </Link>

      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5 lg:p-8">
        <p className="font-mono text-5xl tabular-nums tracking-tight lg:text-6xl">{waiting ? "—" : bookUsd(total)}</p>
        <p className="mt-2 font-mono text-[11px] tracking-[0.16em] text-subtle uppercase">This account · tokens × last print</p>
        <p className="mt-1 text-xs text-white/45">{owner && owner === liveSolAddress() ? "This account signs." : owner ? "Viewing. Switch that wallet to this account before it can trade." : "Connect a wallet."}</p>
        <p className="mt-2 font-mono text-xs text-subtle">
          {waiting
            ? "Reading the wallet…"
            : owner
              ? `${owner.slice(0, 4)}…${owner.slice(-4)}${rows.length ? ` · ${rows.length} name${rows.length === 1 ? "" : "s"}` : ""}`
              : "No wallet connected."}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Stat k="Day move" v={waiting ? "—" : `${day >= 0 ? "+" : "−"}$${Math.abs(day).toFixed(2)}`} />
          <Stat k="Cash" v={waiting ? "—" : formatUsd(usdc)} />
          <Stat k="SOL" v={chain ? `${chain.sol.toFixed(4)} SOL` : "—"} />
          <Stat k="Names" v={waiting ? "—" : String(rows.length)} />
        </div>
        {!waiting && total > 0 ? (
          <div className="mt-4">
            <div className="book-bar" aria-hidden>
              {rows.filter((row) => row.value > 0).slice(0, 6).map((row, i) => (
                <i key={row.mint} style={{ width: `${Math.max(4, (row.value / total) * 100)}%`, background: BAR[i % BAR.length] }} />
              ))}
            </div>
            <p className="mt-2 truncate font-mono text-[11px] text-white/40">
              {rows.filter((row) => row.value > 0).slice(0, 4).map((row) => `${row.symbol} ${Math.round((row.value / total) * 100)}%`).join(" · ")}
            </p>
          </div>
        ) : null}
        <Activity />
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
              const picked = rows.find((row) => row.mint === openMint) ?? rows[0];
              return picked?.mint ? (
                <div className="mb-3 overflow-hidden rounded-2xl bg-black/30 p-2">
                  <p className="px-1 text-sm font-semibold">{picked.symbol} · {formatUsd(picked.value)}</p>
                  <LiveChart compact mint={picked.mint} symbol={picked.symbol} live={picked.last} />
                </div>
              ) : null;
            })()}
            <ul className="grid gap-2 sm:grid-cols-2">
              {rows.map((row, index) => {
                const on = (openMint || rows[0]?.mint) === row.mint;
                const weight = total > 0 ? Math.round((row.value / total) * 100) : 0;
                return (
                  <li key={row.mint} className="hold-card" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
                    <button type="button" onClick={() => setOpenMint(row.mint)} className={cn("glass-dark flex w-full items-center gap-3 rounded-[22px] px-3 py-3 text-left", on && "ring-1 ring-[#d7e36a]/50")}>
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
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </section>
      </>
      )}

      <PasskeyCard />
      <VaultParkPanel />
      <SpendLimit />
      <VaultWallet />
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
        <h2 className="text-2xl tracking-tight">Send cap</h2>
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
                className={cn("min-h-9 rounded-full px-3 font-mono text-xs", cap === n ? "bg-accent text-accent-fg" : "bg-black/40 text-muted")}
              >
                ${n}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
        <h2 className="text-2xl tracking-tight">Next to the park</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">Stake receipts and Kamino shares stay in the trading wallet. The park does not hold them.</p>
        <Link to="/wire" hash="vaults" className="mt-3 inline-flex min-h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg">
          Vaults on Markets
        </Link>
      </section>

      <section className={sleeve ? "space-y-3" : "grid gap-3 lg:grid-cols-2"}>
        {sleeve ? null : (
        <div className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
          <h2 className="text-lg">How a PreStock swap is signed</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted">
            <li>Jupiter builds it inside Senda. There is no trip out to the issuer.</li>
            <li>Only SOL, USDC, and the PreStock mints are allowed. Anything else never reaches the wallet.</li>
            <li>The chain simulates it first. If it would fail, Phantom is not asked.</li>
            <li>Impact over 5%, or a size over the cap, is refused.</li>
            <li>You sign. The key never comes here.</li>
          </ul>
        </div>
        )}
        <div className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
          <h2 className="text-lg">Cash pockets</h2>
          <p className="mt-1 text-sm text-muted">A named pocket of Senda cash on this phone. Not the park. It does not mint USDC.</p>
          <p className="mt-2 font-mono text-xs text-subtle">Cash on hand {formatMoney(wallet.w.balances[ccy] || 0, ccy)}</p>
          <ul className="mt-3 space-y-2">
            {wallet.w.vaults.length === 0 ? <li className="rounded-[22px] bg-black/40 px-3 py-3 text-sm text-subtle">None yet.</li> : null}
            {wallet.w.vaults.map((v) => (
              <li key={v.id} className="rounded-[22px] bg-black/40 px-3 py-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span>{v.name}</span>
                  <span className="font-mono tabular-nums">{formatMoney(v.balance, v.ccy)}</span>
                </div>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => intoVault(v.id)} className="min-h-11 flex-1 rounded-full bg-accent text-sm font-semibold text-accent-fg">In</button>
                  <button type="button" onClick={() => outOfVault(v.id)} className="min-h-11 flex-1 rounded-full bg-white/10 text-sm font-semibold">Out</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              value={pocket}
              onChange={(e) => setPocket(e.target.value)}
              inputMode="decimal"
              aria-label="Amount to move"
              className="min-h-11 w-24 rounded-full border border-white/10 bg-black/40 px-4 font-mono text-sm outline-none"
            />
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              className="min-h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-black/40 px-4 text-sm outline-none"
            />
            <select value={ccy} onChange={(e) => setCcy(e.target.value as Ccy)} className="min-h-11 rounded-full border border-white/10 bg-black/40 px-3 text-sm">
              {CCYS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const r = wallet.openVault(name, ccy);
                if (!r.ok) toast.error(r.error);
                else {
                  setName("");
                  toast.success("Vault opened.");
                }
              }}
              className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg"
            >
              Open
            </button>
          </div>
          <Link to="/payments" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent">Add cash first if the vault says there is not enough.</Link>
        </div>
      </section>

      {sleeve ? null : <FilmBand poster="/images/orbit.jpg" label="The wallet stays the wallet." />}
    </main>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl bg-black/30 px-3 py-3">
      <p className="text-[11px] text-subtle">{k}</p>
      <p className="mt-1 font-mono text-sm">{v}</p>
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
