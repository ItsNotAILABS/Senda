import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MarkFace } from "@/components/holding-cards";
import { distanceLine } from "@/components/market-kit";
import { var95 } from "@/lib/desk-math";
import { signStockSwap } from "@/lib/jup-sign";
import { loadPerpPositions, quoteClose, signPerpRequest } from "@/lib/jup-perps";
import { getPrint } from "@/lib/print";
import { invalidateChain, readChain, splHolding, type ChainToken } from "@/lib/phantom";
import { rememberTrade, onTrades } from "@/lib/trade-log";
import type { HouseListing } from "@/lib/sol-house";

const CASH = new Set(["USDC", "CASH", "USDT"]);

type Row = ChainToken & { price: number };

function qty(n: number): string {
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function PositionsBook({ owner, names }: { owner: string; names?: HouseListing[] }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [sol, setSol] = useState(0);
  const [size, setSize] = useState("1");
  const [openMint, setOpenMint] = useState("");
  const [busy, setBusy] = useState("");
  const [riskNote, setRiskNote] = useState("");

  useEffect(() => {
    if (!owner) {
      setRows([]);
      setSol(0);
      return;
    }
    let live = true;
    const pull = () => {
      readChain(owner)
        .then((snap) => {
          if (!live) return;
          const px = new Map((names || []).map((n) => [n.mint, n.last]));
          setSol(snap.sol);
          const next = snap.tokens
            .filter((t) => t.ui > 0 && !CASH.has(t.symbol))
            .map((t) => ({ ...t, price: px.get(t.mint) || 0 }))
            .sort((a, b) => b.ui * (b.price || 0) - a.ui * (a.price || 0) || a.symbol.localeCompare(b.symbol));
          setRows(next);
        })
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 8000);
    const stop = onTrades(pull);
    return () => {
      live = false;
      window.clearInterval(id);
      stop();
    };
  }, [owner, names]);

  async function trade(row: Row, side: "buy" | "sell" | "close", usdOverride?: number, quiet = false) {
    const n = usdOverride ?? Number(size);
    if (side !== "close" && !(n > 0)) {
      toast.error("Enter a size.");
      return;
    }
    if (!quiet) setBusy(`${row.mint}:${side}`);
    try {
      const held = side === "buy" ? null : await splHolding(owner, row.mint);
      let tokenAmount: bigint | undefined;
      let usd = n;
      if (side !== "buy") {
        const raw = BigInt(held?.raw || "0");
        if (raw <= 0n) throw new Error("This account holds none of that.");
        if (side === "close" || !(row.price > 0)) {
          tokenAmount = raw;
          usd = Math.max(row.ui * row.price, 0.01);
        } else {
          const want = BigInt(Math.max(1, Math.floor((n / row.price) * 10 ** (held?.decimals || row.decimals || 9))));
          tokenAmount = want >= raw ? raw : want;
          usd = Math.max(n, 0.01);
        }
      }
      const done = await signStockSwap({
        owner,
        mint: row.mint,
        side: side === "buy" ? "buy" : "sell",
        usd,
        decimals: held?.decimals || row.decimals || 9,
        tokenAmount,
      });
      rememberTrade({
        symbol: row.symbol,
        side: side === "buy" ? "buy" : "sell",
        usd,
        mint: row.mint,
        signature: done.signature,
      });
      invalidateChain(owner);
      const again = await readChain(owner);
      const px = new Map((names || []).map((name) => [name.mint, name.last]));
      setRows(
        again.tokens
          .filter((t) => t.ui > 0 && !CASH.has(t.symbol))
          .map((t) => ({ ...t, price: px.get(t.mint) || 0 })),
      );
      const left = again.tokens.find((t) => t.mint === row.mint)?.ui ?? 0;
      toast.success(
        side === "buy"
          ? `Added to ${row.symbol}. You hold ${qty(left)}.`
          : left > 0
            ? `Reduced ${row.symbol}. You hold ${qty(left)}.`
            : `Closed ${row.symbol}.`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The position did not change.");
    } finally {
      if (!quiet) setBusy("");
    }
  }

  async function closeShare(row: Row, part: number) {
    const usd = row.ui * row.price * part;
    if (part < 1 && !(usd > 0)) {
      toast.error("No dollar price on that position, so a partial close has nothing to size.");
      return;
    }
    await trade(row, part === 1 ? "close" : "sell", part === 1 ? undefined : usd);
  }

  async function flatten() {
    if (!owner || busy) return;
    setBusy("flatten");
    setRiskNote("");
    try {
      const perps = await loadPerpPositions(owner).catch(() => []);
      for (const pos of perps) {
        const tx = await quoteClose(pos.pubkey);
        const sig = await signPerpRequest(tx, "decrease-position");
        toast.success(`Closed ${pos.asset} perp. ${sig.slice(0, 8)}…`);
      }
      const snap = await readChain(owner);
      const held = snap.tokens.filter((t) => t.ui > 0 && !CASH.has(t.symbol));
      for (const token of held) {
        const px = rows.find((row) => row.mint === token.mint)?.price || 0;
        await trade({ ...token, price: px }, "close", undefined, true);
      }
      if (!perps.length && !held.length) toast.message("Nothing open to flatten.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Flatten stopped. What already signed stays signed.");
    } finally {
      setBusy("");
    }
  }

  async function report(row: Row) {
    setBusy(`risk:${row.mint}`);
    try {
      const lines: string[] = [];
      const print = await getPrint({ data: { mint: row.mint, tf: "1H" } });
      const closes = print.bars.map((bar) => bar.c).filter((n) => n > 0);
      const value = row.ui * row.price;
      const risk = var95(closes, value);
      lines.push(risk ? `${row.symbol} 95% hourly VaR about $${risk.usd.toFixed(2)} on ${money(value)}.` : `${row.symbol} needs 8 hourly closes for VaR.`);
      const perps = await loadPerpPositions(owner).catch(() => []);
      const hit = perps.find((pos) => pos.asset === row.symbol);
      lines.push(hit ? `${hit.asset} ${hit.side} ${hit.leverage.toFixed(1)}×. ${distanceLine(hit.mark, hit.liq)}` : "No Jupiter perp on this symbol, so there is no liquidation distance.");
      setRiskNote(lines.join(" "));
    } catch (error) {
      setRiskNote(error instanceof Error ? error.message : "The risk read did not come back.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section>
      <div className="flex items-end justify-between px-1">
        <p className="text-sm font-semibold">Positions</p>
        <p className="font-mono text-[11px] text-subtle">{sol.toFixed(4)} SOL</p>
      </div>
      {!owner ? <p className="mt-3 px-1 text-sm text-muted">Connect Phantom.</p> : null}
      {owner && rows.length ? (
        <div className="mt-2 flex gap-2 px-1">
          <button type="button" disabled={busy !== ""} onClick={() => void flatten()} className="min-h-11 flex-1 rounded-full bg-[#e11d48] text-sm font-semibold text-white disabled:opacity-40">
            {busy === "flatten" ? "Flattening" : "Flatten"}
          </button>
        </div>
      ) : null}
      {riskNote ? <p className="mt-2 px-1 text-xs leading-relaxed text-white/60">{riskNote}</p> : null}
      {owner && rows.length === 0 ? <p className="mt-3 px-1 text-sm text-muted">No position yet. A buy shows up here.</p> : null}
      <ul className="mt-1">
        {rows.map((row) => {
          const value = row.ui * row.price;
          const locked = busy.startsWith(row.mint);
          const open = openMint === row.mint;
          return (
            <li key={row.mint}>
              <button type="button" onClick={() => setOpenMint(open ? "" : row.mint)} className="flex min-h-14 w-full items-center justify-between gap-3 px-1 text-left">
                <span className="flex min-w-0 items-center gap-3">
                  <MarkFace symbol={row.symbol} mint={row.mint} size={36} />
                  <span>
                    <span className="block text-sm font-semibold">{row.symbol}</span>
                    <span className="block font-mono text-[11px] text-subtle">{qty(row.ui)}</span>
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-mono text-sm tabular-nums">{value > 0 ? money(value) : "Live"}</span>
                </span>
              </button>
              {open ? (
                <div className="grid grid-cols-3 gap-2 px-1 pb-3">
                  <button type="button" disabled={locked} onClick={() => void trade(row, "buy")} className="min-h-11 rounded-xl bg-accent text-sm font-semibold text-accent-fg">Buy</button>
                  <button type="button" disabled={locked} onClick={() => void trade(row, "sell")} className="min-h-11 rounded-xl border border-white/15 text-sm font-semibold">Sell</button>
                  <button type="button" disabled={locked} onClick={() => void trade(row, "close")} className="min-h-11 rounded-xl bg-[#e11d48] text-sm font-semibold text-white">Close</button>
                  <div className="col-span-3 flex gap-2">
                    {[0.25, 0.5, 1].map((part) => (
                      <button key={part} type="button" disabled={locked} onClick={() => void closeShare(row, part)} className="min-h-10 flex-1 rounded-full border border-white/15 text-xs font-semibold">
                        {part === 1 ? "Close all" : `${part * 100}%`}
                      </button>
                    ))}
                    <button type="button" disabled={locked || busy !== ""} onClick={() => void report(row)} className="min-h-10 flex-1 rounded-full bg-white/10 text-xs font-semibold">
                      Risk
                    </button>
                  </div>
                  <label className="col-span-3 flex items-center gap-2 text-xs text-subtle">
                    Size $
                    <input
                      value={size}
                      onChange={(e) => setSize(e.target.value.replace(/[^0-9.]/g, ""))}
                      inputMode="decimal"
                      className="h-10 w-24 rounded-lg border border-white/10 bg-black/40 px-2 font-mono text-fg"
                    />
                  </label>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
