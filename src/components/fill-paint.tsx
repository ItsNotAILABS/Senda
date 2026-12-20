import { useEffect, useState } from "react";
import { MarkFace } from "@/components/holding-cards";
import { lastQuoteMs } from "@/lib/jup-sign";
import { lastBuildMs } from "@/lib/solana-pay";
import { laneOf } from "@/lib/slot";
import { noticeOn } from "@/lib/notices";
import { knownSymbol, pullSymbol, pullTxFace } from "@/lib/mint-name";
import { type TradeFill } from "@/lib/trade-log";

/** Full confirmation after a signature. It stays until it is closed. */
export function FillPaint() {
  const [fill, setFill] = useState<TradeFill | null>(null);
  const [pulled, setPulled] = useState("");
  const [chainFee, setChainFee] = useState(0);
  useEffect(() => {
    return onTradesFromDetail(setFill);
  }, []);
  useEffect(() => {
    const raw = fill?.receivedAsset || fill?.symbol || "";
    if (!fill || (raw && raw.toLowerCase() !== "token")) {
      setPulled("");
      setChainFee(0);
      return;
    }
    const known = fill.mint ? knownSymbol(fill.mint) : "";
    if (known) {
      setPulled(known);
      setChainFee(0);
      return;
    }
    let live = true;
    void (async () => {
      const named = fill.mint ? await pullSymbol(fill.mint) : "";
      const tx = !named && fill.signature ? await pullTxFace(fill.signature) : { symbol: "", feeSol: 0 };
      if (!live) return;
      if (named || tx.symbol) setPulled(named || tx.symbol);
      setChainFee(tx.feeSol);
    })();
    return () => {
      live = false;
    };
  }, [fill]);
  if (!fill) return null;
  const verb = fill.side === "sell" ? "Sold" : fill.side === "send" ? "Sent" : "Bought";
  const rawFace = fill.receivedAsset || fill.symbol;
  const face = rawFace && rawFace.toLowerCase() !== "token" ? rawFace : pulled || rawFace;
  const when = new Date(fill.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const pair = fill.paidAsset && face && fill.paidAsset !== face ? `${fill.paidAsset} → ${face}` : "";
  const heading = pair || fill.title || `${verb} ${fill.symbol}`;
  const qty = fill.qty && fill.qty > 0 ? fill.qty.toLocaleString("en-US", { maximumFractionDigits: 6 }) : "";
  const paid = fill.paidUi && fill.paidUi > 0 ? amount(fill.paidUi, fill.paidAsset || "USDC") : `$${fill.usd.toFixed(2)}`;
  const got = qty ? `${qty} ${face}` : fill.symbol;
  const rows: Array<[string, string]> = [
    ["You paid", paid],
    ["You received", got],
  ];
  if (fill.executed && fill.executed > 0) rows.push(["Executed", `$${fill.executed.toLocaleString("en-US", { maximumFractionDigits: fill.executed >= 1 ? 2 : 6 })}`]);
  if (fill.refPrice && fill.refPrice > 0 && fill.executed && fill.executed > 0) {
    rows.push(["Versus the screen", `${(((fill.executed - fill.refPrice) / fill.refPrice) * 100).toFixed(2)}%`]);
  }
  if (fill.quotedUi && fill.quotedUi > 0) rows.push(["Quoted", `${fill.quotedUi.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${face}`]);
  rows.push(["Slippage room", `${((fill.slippageBps ?? 100) / 100).toFixed(1)}%`]);
  rows.push(["Senda fee", `${fill.platformFeeBps ?? 0} bps`]);
  if (fill.solFee != null) rows.push(["Network fee", `${fill.solFee.toFixed(6)} SOL`]);
  else if (chainFee > 0) rows.push(["Network fee", `${chainFee.toFixed(6)} SOL`]);
  if (fill.ataNew) rows.push(["Token account", `${(fill.solRent ?? 0).toFixed(6)} SOL · once`]);
  else if (fill.solFee != null) rows.push(["Token account", "Already open"]);
  if (fill.solTotal != null) rows.push(["SOL spent", `${fill.solTotal.toFixed(6)} SOL`]);
  rows.push(["Where", "This wallet"]);
  rows.push(["When", when]);
  const timed = fill.side === "send" ? lastBuildMs() : lastQuoteMs();
  if (timed > 0) {
    const lane = laneOf(timed);
    rows.push([fill.side === "send" ? "Built" : "Quoted", `${timed} ms · ${lane === "desk" ? "under 200" : lane === "slot" ? "under 215" : "the road"}`]);
  }
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 sm:items-center" role="dialog" aria-label="Trade confirmation">
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={() => setFill(null)} />
      <article key={fill.signature} className="glass-sheet senda-sheet senda-notice-sheet relative w-full max-w-md overflow-hidden rounded-t-[32px] sm:rounded-[32px]">
        <div className="fill-sheen bg-[#d6ff4a] px-4 pt-5 pb-4 text-[#10140a]">
          <p className="text-[11px] font-semibold tracking-[0.18em] uppercase">Filled</p>
          <h2 className="mt-1 text-3xl tracking-tight">{heading}</h2>
          <div className="fill-row mt-4 flex items-center gap-3">
            {fill.paidAsset && fill.paidAsset !== face ? (
              <>
                <MarkFace symbol={fill.paidAsset} size={42} />
                <span className="fill-pass font-mono text-lg" aria-hidden>→</span>
                <MarkFace symbol={face} size={42} />
                <span className="ml-auto font-mono text-sm">{qty || `$${fill.usd.toFixed(2)}`}</span>
              </>
            ) : (
              <div className="flex w-full items-center gap-3 rounded-2xl bg-[#141414] px-3 py-3 text-white">
                <MarkFace symbol={face} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{face}</span>
                  <span className="block text-xs text-white/55">{verb} just now</span>
                </span>
                <span className="font-mono text-sm">{qty || `$${fill.usd.toFixed(2)}`}</span>
              </div>
            )}
          </div>
        </div>
        <div className="space-y-3 px-4 py-4">
          <p className="fill-amount font-mono text-5xl tabular-nums tracking-tight">
            ${fill.usd > 0 ? fill.usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
          </p>
          <dl className="fill-rows">
            {rows.map(([label, value]) => (
              <div key={label} className="fill-row flex justify-between gap-3 border-b border-white/10 py-2 text-sm">
                <dt className="text-white/45">{label}</dt>
                <dd className="text-right font-mono">{value}</dd>
              </div>
            ))}
            {fill.route ? (
              <div className="fill-row flex items-center justify-between gap-3 border-b border-white/10 py-2 text-sm">
                <dt className="text-white/45">Route</dt>
                <dd className="route-run max-w-[14rem] truncate pl-4 text-right">{fill.route}</dd>
              </div>
            ) : null}
          </dl>
          {fill.ataNew ? <p className="text-xs leading-relaxed text-white/45">A token account was opened for this. That rent is once.</p> : null}
          <a className="fill-row block truncate font-mono text-xs text-[#d6ff4a]" href={`https://solscan.io/tx/${fill.signature}`} target="_blank" rel="noreferrer">
            {fill.signature}
          </a>
          <button type="button" onClick={() => setFill(null)} className="min-h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#10140a]">
            Done
          </button>
        </div>
      </article>
    </div>
  );
}

function amount(n: number, asset: string): string {
  const digits = asset === "USDC" || asset === "CASH" ? 2 : 6;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: digits })} ${asset}`;
}

function ping(fill: TradeFill) {
  if (!noticeOn()) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const verb = fill.title || (fill.side === "sell" ? `Sold ${fill.symbol}` : fill.side === "send" ? `Sent ${fill.symbol}` : `Bought ${fill.symbol}`);
  try {
    new Notification(verb, { body: `$${fill.usd.toFixed(2)}` });
  } catch {
    /* this browser refused the banner */
  }
}

function onTradesFromDetail(setFill: (row: TradeFill) => void) {
  const fn = (ev: Event) => {
    const row = (ev as CustomEvent<TradeFill>).detail;
    if (row?.signature) {
      setFill(row);
      ping(row);
    }
  };
  window.addEventListener("senda-trade", fn);
  return () => window.removeEventListener("senda-trade", fn);
}
