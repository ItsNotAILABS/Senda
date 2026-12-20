import { useEffect, useState } from "react";
import { FillButton } from "@/components/fill-button";
import { priceHeld, radarPage, type RadarBoard, type RadarHit, type ScreenLens, type ScreenSort } from "@/lib/radar-board";
import { readChain, type ChainWallet } from "@/lib/phantom";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

const SOL = "So11111111111111111111111111111111111111112";

function money(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function count(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString("en-US");
}

function pct(n: number | null): string {
  if (n == null) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

function Bars({ rows }: { rows: { label: string; n: number }[] }) {
  const max = Math.max(...rows.map((row) => row.n), 1);
  return (
    <div className="space-y-1.5">
      {rows.map((row, i) => (
        <div key={row.label} className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-2">
          <span className="text-[11px] text-white/45">{row.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-white/10">
            <span className={cn("block h-full rounded-full", i < 3 ? "bg-[#f23645]" : "bg-[#d7e36a]")} style={{ width: `${Math.max(2, (row.n / max) * 100)}%` }} />
          </span>
          <span className="text-right font-mono text-[11px] text-white/60">{row.n}</span>
        </div>
      ))}
    </div>
  );
}

const LENSES: { id: ScreenLens; label: string }[] = [
  { id: "all", label: "All" },
  { id: "up", label: "Up" },
  { id: "down", label: "Down" },
  { id: "volume", label: "Volume" },
  { id: "holders", label: "Holders" },
];

const SORTS: { id: ScreenSort; label: string }[] = [
  { id: "change", label: "Day" },
  { id: "volume", label: "Volume" },
  { id: "liquidity", label: "Depth" },
  { id: "holders", label: "Holders" },
  { id: "mcap", label: "Cap" },
  { id: "traders", label: "Traders" },
  { id: "price", label: "Price" },
];

export function RadarDesk({ house }: { house: HouseListing[] }) {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [board, setBoard] = useState<RadarBoard | null>(null);
  const [rows, setRows] = useState<RadarHit[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [lens, setLens] = useState<ScreenLens>("all");
  const [sort, setSort] = useState<ScreenSort>("change");
  const [q, setQ] = useState("");
  const [needle, setNeedle] = useState("");
  const [chain, setChain] = useState<ChainWallet | null>(null);
  const [marks, setMarks] = useState<Record<string, { symbol: string; price: number; change: number | null }>>({});
  const premium = [...house].filter((row) => row.venue === "prestocks" && row.mark > 0 && row.last > 0).sort((a, b) => Math.abs(a.premium ?? 0) - Math.abs(b.premium ?? 0)).slice(0, 8);

  useEffect(() => {
    let live = true;
    radarPage({ data: { q: needle, lens, sort, page } })
      .then((next) => {
        if (!live) return;
        setBoard(next.board);
        setRows(next.rows);
        setTotal(next.total);
        setPages(next.pages);
        setPage(next.page);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [needle, lens, sort, page]);

  useEffect(() => {
    if (!owner) {
      setChain(null);
      return;
    }
    let live = true;
    readChain(owner)
      .then(async (held) => {
        if (!live) return;
        setChain(held);
        const priced = await priceHeld({ data: { mints: held.tokens.map((row) => row.mint).slice(0, 39) } });
        if (!live) return;
        const next: Record<string, { symbol: string; price: number; change: number | null }> = {};
        for (const row of priced) next[row.mint] = row;
        setMarks(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [owner]);

  const peak = Math.max(...rows.map((row) => Math.abs(row.change ?? 0) || row.volume || 1), 1);
  const solPx = marks[SOL]?.price ?? 0;
  const held = chain
    ? [
        ...(chain.sol > 0 ? [{ mint: SOL, symbol: "SOL", ui: chain.sol, usd: chain.sol * solPx }] : []),
        ...chain.tokens.map((row) => ({ mint: row.mint, symbol: marks[row.mint]?.symbol || row.symbol, ui: row.ui, usd: row.ui * (marks[row.mint]?.price ?? 0) })),
      ].filter((row) => row.ui > 0)
    : [];
  const bookValue = held.reduce((sum, row) => sum + row.usd, 0);
  const largest = held.reduce((best, row) => (row.usd > best ? row.usd : best), 0);
  const breadth = board && board.withChange > 0 ? board.up / board.withChange : 0;

  return (
    <div className="space-y-3 px-3 py-3">
      <header>
        <p className="text-[11px] tracking-[0.16em] text-[#d7e36a] uppercase">Radar</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Every priced name. One page at a time.</h1>
        <p className="mt-1 text-sm text-white/55">
          {board
            ? `${board.priced.toLocaleString("en-US")} with a price. ${board.holdersKnown.toLocaleString("en-US")} with a holder count. ${board.mcapKnown.toLocaleString("en-US")} with a market cap. Public Jupiter fields. A name that only has a price shows a dash.`
            : "Reading the tape."}
        </p>
      </header>

      {board ? (
        <section className="glass-dark rounded-2xl p-3">
          <div className="grid grid-cols-4 gap-2">
            <Stat k="Up" v={board.up.toLocaleString("en-US")} />
            <Stat k="Down" v={board.down.toLocaleString("en-US")} />
            <Stat k="Priced" v={board.priced.toLocaleString("en-US")} />
            <Stat k="This page" v={total.toLocaleString("en-US")} />
          </div>
          <p className="mt-3 text-[11px] text-white/40">Advance / decline</p>
          <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-[#f23645]/70">
            <span className="h-full bg-[#d7e36a]" style={{ width: `${Math.round(breadth * 100)}%` }} />
          </div>
          <p className="mt-1 font-mono text-[11px] text-white/50">{Math.round(breadth * 100)}% of names with a day move are up.</p>
          <div className="mt-3">
            <Bars rows={board.buckets} />
          </div>
        </section>
      ) : null}

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(0);
          setNeedle(q.trim());
        }}
      >
        <input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Symbol or name" className="glass-dark min-h-11 min-w-0 flex-1 rounded-full px-4 text-sm outline-none" />
        <button type="submit" className="min-h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black">Find</button>
      </form>

      <div className="flex gap-1 overflow-x-auto">
        {LENSES.map((row) => (
          <button key={row.id} type="button" onClick={() => { setLens(row.id); setPage(0); }} className={cn("min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold", lens === row.id ? "bg-[#d7e36a] text-black" : "glass-dark text-white/70")}>{row.label}</button>
        ))}
      </div>
      <div className="flex gap-1 overflow-x-auto">
        {SORTS.map((row) => (
          <button key={row.id} type="button" onClick={() => { setSort(row.id); setPage(0); }} className={cn("min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold", sort === row.id ? "bg-white text-black" : "glass-dark text-white/70")}>{row.label}</button>
        ))}
      </div>

      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.id} className="glass-dark rounded-2xl px-3 py-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{row.symbol}</p>
                <p className="truncate text-[11px] text-white/40">{row.name}</p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm tabular-nums">{formatUsd(row.price)}</p>
                <p className={cn("font-mono text-[11px]", (row.change ?? 0) < 0 ? "text-[#f23645]" : "text-[#d7e36a]")}>{pct(row.change)}</p>
              </div>
            </div>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/10">
              <span className={cn("block h-full rounded-full", (row.change ?? 0) < 0 ? "bg-[#f23645]" : "bg-[#d7e36a]")} style={{ width: `${Math.max(4, (Math.abs(row.change ?? 0) / peak) * 100)}%` }} />
            </span>
            <div className="mt-2 grid grid-cols-4 gap-1 text-[11px] text-white/50">
              <span>Vol {money(row.volume)}</span>
              <span>Depth {money(row.liquidity)}</span>
              <span>Hold {count(row.holders)}</span>
              <span>Cap {money(row.mcap)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-white/35">{row.traders > 0 ? `${count(row.traders)} traders today` : "No trader count on this row"}</span>
              <FillButton mint={row.id} usd={10} price={row.price} symbol={row.symbol} label={`Buy $10`} className="inline-flex min-h-9 items-center rounded-full bg-[#d7e36a] px-3 text-xs font-semibold text-black" />
            </div>
          </li>
        ))}
        {board && rows.length === 0 ? <li className="px-1 py-4 text-sm text-white/45">Nothing in this cut.</li> : null}
      </ul>

      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={page <= 0} onClick={() => setPage((n) => Math.max(0, n - 1))} className="min-h-10 rounded-full glass-dark px-4 text-sm disabled:opacity-30">Back</button>
        <p className="font-mono text-[11px] text-white/45">{page + 1} / {pages}</p>
        <button type="button" disabled={page + 1 >= pages} onClick={() => setPage((n) => n + 1)} className="min-h-10 rounded-full glass-dark px-4 text-sm disabled:opacity-30">Next</button>
      </div>

      <section className="glass-dark rounded-2xl p-3">
        <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">This wallet, from the chain</p>
        {!owner ? <p className="mt-2 text-sm text-white/55">Connect a Solana wallet. Balances are read from the account. Prices come from the same tape.</p> : null}
        {owner && !chain ? <p className="mt-2 text-sm text-white/55">Reading the account.</p> : null}
        {chain ? (
          <>
            <p className="mt-2 font-mono text-3xl tabular-nums">{bookValue > 0 ? formatUsd(bookValue) : "—"}</p>
            <p className="mt-1 text-[11px] text-white/40">
              {held.length} lines. {chain.txs.length} recent signatures. {bookValue > 0 ? `Largest line is ${Math.round((largest / bookValue) * 100)}% of the priced book.` : "Unpriced lines stay out of the total."} Not a profit-and-loss.
            </p>
            <ul className="mt-3 space-y-2">
              {held.sort((a, b) => b.usd - a.usd).slice(0, 12).map((row) => (
                <li key={row.mint}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-semibold">{row.symbol}</span>
                    <span className="font-mono text-xs text-white/70">{row.usd > 0 ? formatUsd(row.usd) : "No price"}</span>
                  </div>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/10">
                    <span className="block h-full rounded-full bg-[#d7e36a]" style={{ width: `${bookValue > 0 ? Math.max(2, (row.usd / bookValue) * 100) : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            {chain.txs.length ? (
              <ul className="mt-3 space-y-1">
                {chain.txs.slice(0, 6).map((tx) => (
                  <li key={tx.signature} className="flex items-center justify-between font-mono text-[11px] text-white/45">
                    <span>{tx.signature.slice(0, 8)}…</span>
                    <span>{tx.err ? "Failed" : "Confirmed"}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </section>

      {premium.length ? (
        <section>
          <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">Against the mark</p>
          <ul className="mt-2 space-y-2">
            {premium.map((row) => (
              <li key={row.id} className="glass-dark rounded-2xl px-3 py-2">
                <div className="flex items-baseline justify-between">
                  <p className="text-sm font-semibold">{row.symbol}</p>
                  <p className={cn("font-mono text-xs", (row.premium ?? 0) < 0 ? "text-[#d7e36a]" : "text-[#f23645]")}>{formatPremium(row.premium)}</p>
                </div>
                <p className="text-[11px] text-white/40">Last {formatUsd(row.last)} · mark {formatUsd(row.mark)}</p>
                <FillButton mint={row.mint} usd={10} price={row.last} symbol={row.symbol} label={`Buy $10 ${row.symbol}`} className="mt-2 inline-flex min-h-10 items-center text-xs font-semibold text-white/70" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <p className="text-[11px] text-white/40">{k}</p>
      <p className="font-mono text-lg tabular-nums">{v}</p>
    </div>
  );
}
