import { useMemo, useState } from "react";
import { getPrint } from "@/lib/print";
import { loadPerpBook, PERP_MARKETS } from "@/lib/jup-perps";
import { listTrades } from "@/lib/trade-log";
import { corr, liqDistance, returns, rsi, scanRank, sizeFromRisk, sma, tapeSentiment, var95, type ScanRow } from "@/lib/desk-math";

type Tool = "scan" | "deriv" | "mood" | "marks" | "corr" | "tape" | "size";

const TOOLS: { id: Tool; label: string }[] = [
  { id: "scan", label: "Scanner" },
  { id: "deriv", label: "Derivatives" },
  { id: "mood", label: "Sentiment" },
  { id: "marks", label: "Indicators" },
  { id: "corr", label: "Correlation" },
  { id: "tape", label: "Tape" },
  { id: "size", label: "Size" },
];

function money(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(2)}`;
}

export function MarketKit({ rows }: { rows: (ScanRow & { id?: string })[] }) {
  const [tool, setTool] = useState<Tool>("scan");
  const [q, setQ] = useState("");
  const [symbol, setSymbol] = useState("");
  const [other, setOther] = useState("");
  const [note, setNote] = useState("");
  const [equity, setEquity] = useState("1000");
  const [risk, setRisk] = useState("1");
  const [stop, setStop] = useState("5");
  const [derivs, setDerivs] = useState<{ asset: string; price: number; long: number; short: number; vol: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const ranked = useMemo(() => scanRank(rows, q).slice(0, 12), [rows, q]);
  const mood = useMemo(() => tapeSentiment(rows), [rows]);
  const picked = ranked.find((row) => row.symbol === symbol) || ranked[0];
  const second = ranked.find((row) => row.symbol === other) || rows.find((row) => row.symbol === other);

  async function readMarks() {
    if (!picked) return;
    const mint = picked?.id;
    if (!mint) {
      setNote("This row has a price and no mint, so there are no candles to read.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const print = await getPrint({ data: { mint, tf: "1H" } });
      const closes = print.bars.map((bar) => bar.c).filter((n) => n > 0);
      const slow = sma(closes, 20);
      const fast = sma(closes, 8);
      const strength = rsi(closes, 14);
      const risked = var95(closes, Number(equity) || picked.price);
      setNote(
        [
          `${picked.symbol} · ${closes.length} hourly closes.`,
          fast != null && slow != null ? `SMA 8 ${fast.toFixed(4)} · SMA 20 ${slow.toFixed(4)}.` : "Not enough closes for a moving average.",
          strength != null ? `RSI 14 ${strength.toFixed(1)}.` : "Not enough closes for RSI.",
          risked ? `95% candle VaR about ${money(risked.usd)} on $${Number(equity) || 0} (${(risked.ret * 100).toFixed(2)}% of a bar).` : "VaR needs 8 closes.",
        ].join(" "),
      );
    } catch (error) {
      setNote(error instanceof Error ? error.message : "The candles did not come back.");
    } finally {
      setBusy(false);
    }
  }

  async function readCorr() {
    const aMint = picked?.id;
    const bMint = second?.id;
    if (!aMint || !bMint || !picked || !second) {
      setNote("Pick two names that have a mint.");
      return;
    }
    setBusy(true);
    try {
      const [a, b] = await Promise.all([getPrint({ data: { mint: aMint, tf: "1H" } }), getPrint({ data: { mint: bMint, tf: "1H" } })]);
      const rho = corr(returns(a.bars.map((bar) => bar.c)), returns(b.bars.map((bar) => bar.c)));
      setNote(rho == null ? "Not enough overlapping hours." : `${picked.symbol} and ${second.symbol} move together at ${rho.toFixed(2)} on the hourly closes. 1 is the same path. This is not a hedge.`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "The candles did not come back.");
    } finally {
      setBusy(false);
    }
  }

  async function readDerivs() {
    setBusy(true);
    setNote("");
    try {
      const books = await Promise.all(
        PERP_MARKETS.map(async (market) => {
          const book = await loadPerpBook(market.mint);
          return {
            asset: market.asset,
            price: book.stats.price,
            long: book.pool.longLiquidity,
            short: book.pool.shortLiquidity,
            vol: book.stats.volume,
          };
        }),
      );
      setDerivs(books);
      setNote("Jupiter perps. Long and short liquidity are the pool, not a position. Borrow is not shown until the pool sends it.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Jupiter perps did not answer.");
    } finally {
      setBusy(false);
    }
  }

  const sized = sizeFromRisk(Number(equity), Number(risk), Number(stop));
  const fills = typeof window === "undefined" ? [] : listTrades().slice(0, 8);

  return (
    <section className="mt-3 rounded-[22px] border border-white/10 bg-[#10141c] p-3">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Tools</p>
      <h2 className="mt-1 text-lg font-semibold">The tape you already have.</h2>
      <div className="mt-3 flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {TOOLS.map((row) => (
          <button key={row.id} type="button" onClick={() => setTool(row.id)} className={`h-9 shrink-0 rounded-full px-3 text-xs font-semibold ${tool === row.id ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>
            {row.label}
          </button>
        ))}
      </div>

      {tool === "scan" ? (
        <div className="mt-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter the tape" className="min-h-11 w-full rounded-full bg-black/40 px-4 text-sm outline-none" />
          <ul className="mt-2 divide-y divide-white/10">
            {ranked.map((row) => (
              <li key={row.symbol} className="flex items-center justify-between py-2 text-sm">
                <span>
                  <span className="font-semibold">{row.symbol}</span>
                  <span className="ml-2 text-white/40">{row.name || ""}</span>
                </span>
                <span className="font-mono text-xs">
                  {row.price.toPrecision(4)} · {(row.change ?? 0) >= 0 ? "+" : ""}
                  {(row.change ?? 0).toFixed(2)}% · {money(row.volume || 0)}
                </span>
              </li>
            ))}
          </ul>
          {!ranked.length ? <p className="mt-2 text-sm text-white/45">The tape is empty.</p> : null}
        </div>
      ) : null}

      {tool === "mood" ? (
        <p className="mt-3 text-sm leading-relaxed text-white/70">
          {mood.score == null
            ? "No changes on this tape."
            : `${mood.score}% of this tape is up. ${mood.up} up, ${mood.down} down, ${mood.flat} flat. That is the share of names, not a fear index and not a forecast.`}
        </p>
      ) : null}

      {tool === "deriv" ? (
        <div className="mt-3">
          <button type="button" disabled={busy} onClick={() => void readDerivs()} className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
            {busy ? "Reading" : "Read SOL, ETH, BTC"}
          </button>
          <ul className="mt-2 space-y-2">
            {derivs.map((row) => (
              <li key={row.asset} className="rounded-2xl bg-black/30 px-3 py-2 text-sm">
                <p className="font-semibold">{row.asset} · {row.price ? `$${row.price.toLocaleString("en-US")}` : "—"}</p>
                <p className="text-xs text-white/50">Long liquidity {money(row.long)} · short liquidity {money(row.short)} · 24h volume {money(row.vol)}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tool === "marks" || tool === "corr" || tool === "size" ? (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-white/45">
              Name
              <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl bg-black/40 px-2 text-sm text-white">
                <option value="">Largest move</option>
                {scanRank(rows).slice(0, 20).map((row) => (
                  <option key={row.symbol} value={row.symbol}>{row.symbol}</option>
                ))}
              </select>
            </label>
            {tool === "corr" ? (
              <label className="text-xs text-white/45">
                Against
                <select value={other} onChange={(e) => setOther(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl bg-black/40 px-2 text-sm text-white">
                  <option value="">Pick</option>
                  {scanRank(rows).slice(0, 20).map((row) => (
                    <option key={row.symbol} value={row.symbol}>{row.symbol}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="text-xs text-white/45">
                Equity $
                <input value={equity} onChange={(e) => setEquity(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-11 w-full rounded-xl bg-black/40 px-3 font-mono text-sm outline-none" />
              </label>
            )}
          </div>
          {tool === "size" ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-white/45">
                Risk %
                <input value={risk} onChange={(e) => setRisk(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-11 w-full rounded-xl bg-black/40 px-3 font-mono text-sm outline-none" />
              </label>
              <label className="text-xs text-white/45">
                Stop %
                <input value={stop} onChange={(e) => setStop(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-11 w-full rounded-xl bg-black/40 px-3 font-mono text-sm outline-none" />
              </label>
              <p className="col-span-2 text-sm text-white/70">{"error" in sized ? sized.error : sized.why} A buy of that size is 0.10%. A sell back to USDC is free.</p>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => void (tool === "corr" ? readCorr() : readMarks())} className="min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
              {busy ? "Reading" : tool === "corr" ? "Read both" : "Read candles"}
            </button>
          )}
        </div>
      ) : null}

      {tool === "tape" ? (
        <div className="mt-3">
          <p className="text-xs text-white/45">Prints from this load, then fills this phone already signed. Not a live tick tape.</p>
          <ul className="mt-2 space-y-1">
            {ranked.slice(0, 6).map((row) => (
              <li key={row.symbol} className="flex justify-between font-mono text-xs text-white/70">
                <span>{row.symbol}</span>
                <span>{row.price.toPrecision(4)} {(row.change ?? 0) >= 0 ? "+" : ""}{(row.change ?? 0).toFixed(2)}%</span>
              </li>
            ))}
            {fills.map((row) => (
              <li key={row.signature} className="flex justify-between font-mono text-xs text-[#d6ff4a]">
                <span>{row.side} {row.symbol}</span>
                <span>${row.usd.toFixed(2)} · {row.signature.slice(0, 6)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {note ? <p className="mt-3 text-sm leading-relaxed text-white/65">{note}</p> : null}
    </section>
  );
}

export function distanceLine(mark: number, liq: number): string {
  const d = liqDistance(mark, liq);
  if (d == null) return "No liquidation price on this position.";
  return `Liquidation is ${(Math.abs(d) * 100).toFixed(1)}% ${d >= 0 ? "under" : "over"} the mark.`;
}
