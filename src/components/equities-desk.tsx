import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { TransferAgent } from "@/components/transfer-agent";
import { FillButton } from "@/components/fill-button";
import { LiveChart } from "@/components/price-chart";
import { coinPx } from "@/components/coin-ticker";
import { outUi, quoteJup, type JupQuote } from "@/lib/jup-exec";
import { type EquityBook, type ListedStock, type StockReserve } from "@/lib/equities";
import { tapeNow, watchTape } from "@/lib/live-tape";
import { WalletPicker } from "@/components/wallet-picker";
import { digestBooks } from "@/lib/books";
import { CCYS, formatMoney } from "@/lib/wallet";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

export function EquitiesDesk({ book, view = "all", note }: { book: EquityBook; view?: "all" | "market" | "borrow"; note?: string }) {
  const [symbol, setSymbol] = useState(book.stocks.find((s) => s.symbol === "SPYx")?.symbol ?? book.stocks[0]?.symbol ?? "");
  const [query, setQuery] = useState("");
  const stock = book.stocks.find((s) => s.symbol === symbol) ?? book.stocks[0];
  const reserve = book.reserves.find((r) => r.symbol === stock?.symbol);
  const [usd, setUsd] = useState(100);
  const [pct, setPct] = useState(0.5);
  const wallet = useWallet();
  const borrow = stock && reserve ? usd * reserve.maxLtv * pct : 0;
  const digest = digestBooks(wallet.w, wallet.usdPer);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return book.stocks;
    return book.stocks.filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
  }, [book.stocks, query]);

  return (
    <div className="flex flex-col">
      <XMarket stocks={book.stocks} symbol={symbol} onPick={setSymbol} />
      {view === "market" ? null : (
      <section className="grid gap-8 border-b border-border px-5 py-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8">
        <div>
          <p className="text-sm text-muted">
            {reserve ? `You can spend this without selling ${stock?.symbol}` : "Pick a share Kamino will lend against"}
          </p>
          <p className="mt-2 font-display text-7xl tabular-nums tracking-tight">
            {reserve ? `$${borrow.toFixed(0)}` : "—"}
          </p>
          <p className="mt-3 max-w-xl text-sm text-muted">
            {reserve
              ? `That is ${(pct * 100).toFixed(0)}% of what Kamino allows on $${usd} of ${stock?.symbol}. The share stays yours. The store never sees it.`
              : `${stock?.symbol ?? "This name"} is listed, but it is not in the Kamino xStocks market. SPYx is.`}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {CCYS.map((c) => (
              <span key={c} className="rounded-full bg-elevated px-3 py-1 font-mono text-xs tabular-nums">
                {c} {formatMoney(wallet.w.balances[c] || 0, c)}
              </span>
            ))}
            <span className={cn("rounded-full px-3 py-1 font-mono text-xs", digest.tied ? "bg-elevated text-up" : "bg-down/15 text-down")}>
              Books {digest.tied ? "tied" : "break"}
            </span>
          </div>
        </div>
        {stock && reserve ? (
          <GhostSpend
            amount={borrow}
            stock={stock.symbol}
            onMint={(cap, merchant) => wallet.issueCheckout(cap, merchant, "SENDA")}
          />
        ) : null}
      </section>
      )}

      {view === "borrow" ? null : (
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="border-b border-border xl:border-r xl:border-b-0">
          <div className="flex items-center justify-between gap-3 px-5 py-3 lg:px-8">
            <div>
              <h2 className="text-sm font-medium">Market</h2>
              {note ? <p className="mt-1 max-w-xl text-xs text-muted">{note}</p> : null}
            </div>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a share"
              className="min-h-9 w-44 rounded-lg bg-elevated px-3 text-sm outline-none placeholder:text-subtle"
            />
          </div>
          <div className="px-5 pb-4 lg:px-8">
            <TransferAgent surface="stocks" owner={wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? ""} symbol={stock?.symbol ?? ""} mint={stock?.mint ?? ""} halted={stock?.halted} />
          </div>
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-subtle">
              <tr>
                <th className="px-5 py-2 font-medium lg:px-8">Share</th>
                <th className="px-2 py-2 font-medium">Session</th>
                {view === "market" ? (
                  <>
                    <th className="px-2 py-2 text-right font-medium">Price</th>
                    <th className="px-5 py-2 text-right font-medium lg:px-8">24h</th>
                  </>
                ) : (
                  <>
                    <th className="px-2 py-2 text-right font-medium">Max borrow</th>
                    <th className="px-5 py-2 text-right font-medium lg:px-8">Rate</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const r = book.reserves.find((x) => x.symbol === s.symbol);
                const on = s.symbol === stock?.symbol;
                return (
                  <tr
                    key={s.mint}
                    onClick={() => setSymbol(s.symbol)}
                    className={cn("cursor-pointer border-t border-border", on ? "bg-elevated" : "hover:bg-surface")}
                  >
                    <td className="px-5 py-3 lg:px-8">
                      <span className="font-medium">{s.symbol}</span>
                      <span className="mt-0.5 block text-xs text-muted">{s.name}</span>
                      {s.route ? (
                        <span className="mt-0.5 block font-mono text-[10px] text-subtle">
                          {s.impactPct?.toFixed(2)}% · {s.route}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-2 py-3">
                      <span className={cn("text-xs", s.halted ? "text-down" : s.open ? "text-up" : "text-muted")}>
                        {s.halted ? "Halted" : s.open ? "Open" : "Closed"}
                      </span>
                      <span className="mt-0.5 block font-mono text-[11px] text-subtle">{s.hours}</span>
                    </td>
                    <td className="px-2 py-3 text-right font-mono tabular-nums">
                      {view === "market" ? (s.price && s.price > 0 ? `$${s.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—") : r ? `${(r.maxLtv * 100).toFixed(0)}%` : "—"}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums lg:px-8">
                      {view === "market" ? (s.change ? `${s.change > 0 ? "+" : ""}${s.change.toFixed(2)}%` : "—") : r ? `${(r.borrowApy * 100).toFixed(2)}%` : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="px-5 py-6 text-sm text-muted">The issuer book did not come back.</p> : null}
        </section>

        <aside className="px-5 py-4 lg:px-6">
          {stock ? (
            <>
              <p className="text-xs text-subtle">{stock.name}</p>
              <h2 className="font-display text-4xl">{stock.symbol}</h2>
              <p className="mt-2 text-sm text-muted">
                {stock.open && !stock.halted ? "Session is open." : stock.halted ? "Halted." : "Session is closed. Loan terms are still live."}
              </p>
              <div className="mt-4 flex gap-1">
                {[100, 500, 2000].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setUsd(n)}
                    className={cn("min-h-9 rounded-lg px-3 font-mono text-xs tabular-nums", usd === n ? "bg-fg text-bg" : "bg-elevated text-muted")}
                  >
                    ${n}
                  </button>
                ))}
              </div>
              <div className="mt-4 rounded-xl border border-border p-4">
                <p className="text-xs text-subtle">Buy</p>
                <Quote mint={stock.mint} usd={usd} />
                {stock.halted ? (
                  <p className="mt-3 text-sm text-white/45">The issuer halted it. Nothing is signed.</p>
                ) : (
                  <FillButton
                    mint={stock.mint}
                    usd={usd}
                    label={`Buy $${usd} in your wallet`}
                    className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent"
                  />
                )}
              </div>
              {reserve ? (
                <div className="mt-3 rounded-xl border border-border p-4">
                  <Collateral stock={stock} reserve={reserve} usd={usd} pct={pct} onPct={setPct} />
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">Kamino does not lend against this one.</p>
              )}
              <div className="mt-6 border-t border-border pt-4">
                <WalletPicker />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">No listed names.</p>
          )}
        </aside>
      </div>
      )}
    </div>
  );
}

function XMarket({ stocks, symbol, onPick }: { stocks: ListedStock[]; symbol: string; onPick: (symbol: string) => void }) {
  const [tape, setTape] = useState(tapeNow);
  const [q, setQ] = useState("");
  const [cap, setCap] = useState(24);
  useEffect(() => watchTape(setTape), []);
  const byMint = useMemo(() => new Map(tape.map((row) => [row.id, row])), [tape]);
  const needle = q.trim().toLowerCase();
  const rows = stocks.filter((stock) => !needle || `${stock.symbol} ${stock.name}`.toLowerCase().includes(needle));
  const shown = rows.slice(0, cap);
  const stock = stocks.find((row) => row.symbol === symbol) ?? rows[0] ?? null;
  const quote = stock ? byMint.get(stock.mint) : undefined;
  const price = stock?.price || quote?.price || 0;
  const change = stock?.price ? (stock.change ?? null) : (quote?.change ?? stock?.change ?? null);
  const volume = stock?.volume || quote?.volume || 0;
  return (
    <section className="border-b border-white/10 px-4 py-4">
      {stock ? (
        <>
          <p className="text-sm text-white/45">{stock.name}</p>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-3xl font-semibold">{stock.symbol}</h2>
            <span className={cn("rounded-full px-2 py-1 text-xs font-semibold", (change ?? 0) < 0 ? "bg-[#3a1520] text-[#ff5d73]" : "bg-[#1c2a12] text-[#c6f56a]")}>
              {change == null ? stock.halted ? "Halted" : stock.open ? "Open" : "Closed" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
            </span>
          </div>
          <p className="mt-2 font-mono text-4xl">{price > 0 ? coinPx(price) : "—"}</p>
          <p className="mt-1 font-mono text-xs text-white/45">
            {volume ? `${volume >= 1e6 ? `$${(volume / 1e6).toFixed(1)}M` : volume >= 1e3 ? `$${(volume / 1e3).toFixed(0)}K` : `$${Math.round(volume)}`} 24h` : "24h volume lands with the quote"}
            {stock.halted ? " · Halted" : ""}
          </p>
          <div className="mt-3 overflow-hidden rounded-2xl bg-black/40">
            <LiveChart compact mint={stock.mint} symbol={stock.symbol} live={price} />
          </div>
          <div className="mt-3">
            {stock.halted ? (
              <button type="button" disabled className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-white/10 text-sm font-semibold text-white/40">The issuer halted it</button>
            ) : (
              <FillButton mint={stock.mint} usd={25} label={`Buy $25 ${stock.symbol}`} className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#d7e36a] text-sm font-semibold text-black" />
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-white/45">No listed names.</p>
      )}
      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">The book</p>
          <p className="mt-1 text-sm text-white/45">{rows.length.toLocaleString("en-US")} xStocks. Priced names sit first. You sign the buy.</p>
        </div>
      </div>
      <input value={q} onChange={(e) => { setQ(e.target.value); setCap(24); }} placeholder="Find a share" className="mt-3 min-h-11 w-full rounded-full bg-[#1c1c1e] px-4 text-sm outline-none" />
      <ul className="mt-3 overflow-hidden rounded-2xl glass">
        {shown.map((row) => {
          const mark = byMint.get(row.mint);
          const px = row.price || mark?.price || 0;
          const ch = row.price ? (row.change ?? null) : (mark?.change ?? row.change ?? null);
          const vol = row.volume || mark?.volume || 0;
          return (
            <li key={row.mint} className="border-b border-white/10 last:border-0">
              <button type="button" onClick={() => onPick(row.symbol)} className={cn("flex w-full items-center gap-3 px-3 py-3 text-left", row.symbol === stock?.symbol && "glass")}>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{row.symbol}</span>
                  <span className="block truncate text-[12px] text-white/45">{row.name}{vol ? ` · ${vol >= 1e6 ? `$${(vol / 1e6).toFixed(1)}M` : vol >= 1e3 ? `$${(vol / 1e3).toFixed(0)}K` : `$${Math.round(vol)}`} 24h` : ""}</span>
                </span>
                <span className="text-right">
                  <span className="block font-mono text-[16px] tabular-nums">{px > 0 ? coinPx(px) : "—"}</span>
                  <span className={cn("font-mono text-[12px]", ch == null ? "text-white/35" : ch < 0 ? "text-[#ff5d73]" : "text-[#c6f56a]")}>
                    {ch == null ? (row.halted ? "Halted" : row.open ? "Open" : "Closed") : `${ch >= 0 ? "+" : ""}${ch.toFixed(1)}%`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {shown.length < rows.length ? (
        <button type="button" onClick={() => setCap((n) => n + 40)} className="mt-3 min-h-11 w-full rounded-full border border-white/15 text-sm font-semibold">
          Show {Math.min(40, rows.length - shown.length)} more
        </button>
      ) : null}
      <p className="mt-2 text-xs text-white/40">Borrow sits under the book. A halted name can still be read. It is not a buy.</p>
    </section>
  );
}

function Quote({ mint, usd }: { mint: string; usd: number }) {
  const [q, setQ] = useState<JupQuote | { error: string } | null>(null);
  useEffect(() => {
    let live = true;
    setQ(null);
    quoteJup({ data: { mint, usd, side: "buy" } })
      .then((r) => live && setQ(r))
      .catch(() => live && setQ({ error: "Jupiter did not quote. The buy still asks the other venues." }));
    return () => {
      live = false;
    };
  }, [mint, usd]);
  if (!q) return <p className="mt-2 text-sm text-muted">Asking the book…</p>;
  if ("error" in q) return <p className="mt-2 text-sm text-down">{q.error}</p>;
  return (
    <p className="mt-2 font-mono text-sm">
      ${usd} buys {outUi(q, 8).toFixed(4)} · {q.route[0] || "Jupiter"}
    </p>
  );
}

function Collateral({
  stock,
  reserve,
  usd,
  pct,
  onPct,
}: {
  stock: ListedStock;
  reserve: StockReserve;
  usd: number;
  pct: number;
  onPct: (n: number) => void;
}) {
  const [q, setQ] = useState<JupQuote | { error: string } | null>(null);
  useEffect(() => {
    let live = true;
    quoteJup({ data: { mint: stock.mint, usd, side: "buy" } })
      .then((r) => live && setQ(r))
      .catch(() => live && setQ({ error: "no quote" }));
    return () => {
      live = false;
    };
  }, [stock.mint, usd]);
  const tokens = q && !("error" in q) ? outUi(q, 8) : 0;
  const maxBorrow = usd * reserve.maxLtv * pct;
  return (
    <>
      <p className="text-xs text-subtle">Borrow</p>
      <p className="mt-1 text-sm">
        ${usd.toFixed(0)} of {stock.symbol}
        {tokens ? ` is about ${tokens.toFixed(4)} tokens` : ""}. Kamino lends up to {(reserve.maxLtv * 100).toFixed(0)}%.
      </p>
      <label className="mt-3 block text-xs text-subtle">How much of that limit</label>
      <input
        type="range"
        min={0.1}
        max={1}
        step={0.05}
        value={pct}
        onChange={(e) => onPct(Number(e.target.value))}
        className="mt-1 w-full"
      />
      <p className="font-mono text-sm">${maxBorrow.toFixed(0)} USDC · {(reserve.borrowApy * 100).toFixed(2)}% a year</p>
      <p className="mt-1 text-xs text-subtle">
        ${fmt(reserve.supplyUsd)} already in this market. If the share falls through the limit, Kamino can sell part of it.
      </p>
      <p className="mt-3 text-sm text-muted">The buy signs in your wallet. This page does not send you out to borrow.</p>
    </>
  );
}

function GhostSpend({
  amount,
  stock,
  onMint,
}: {
  amount: number;
  stock: string;
  onMint: (
    cap: number,
    merchant: string,
  ) => { ok: true; reveal: { pan: string; cvv: string; expiry: string; last4: string } } | { ok: false; error: string };
}) {
  const [reveal, setReveal] = useState<{ pan: string; cvv: string; expiry: string; last4: string } | null>(null);
  const cap = Math.max(1, Math.round(amount));
  return (
    <div className="rounded-xl bg-fg p-4 text-bg">
      <p className="text-xs uppercase opacity-60">Pay</p>
      <p className="mt-1 text-sm">
        One number for ${cap}, locked to {stock}. The store sees this. It does not see the share or your bank. We do not keep the number.
      </p>
      {!reveal ? (
        <button
          type="button"
          onClick={() => {
            const r = onMint(cap, stock);
            if (!r.ok) toast.error(r.error);
            else setReveal(r.reveal);
          }}
          className="mt-3 min-h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-accent-fg"
        >
          Mint the number
        </button>
      ) : (
        <>
          <p className="mt-3 font-mono text-lg tracking-wide">{reveal.pan}</p>
          <p className="mt-1 font-mono text-sm opacity-70">
            {reveal.expiry} · {reveal.cvv}
          </p>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(reveal.pan.replace(/\s/g, ""));
              toast.success("Copied. Still not saved.");
            }}
            className="mt-3 min-h-10 rounded-lg bg-bg px-4 text-sm font-semibold text-fg"
          >
            Copy
          </button>
        </>
      )}
    </div>
  );
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return n.toFixed(0);
}
