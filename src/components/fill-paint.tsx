import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Copy } from "lucide-react";
import { MarkFace } from "@/components/holding-cards";
import { isSig, solscanTx } from "@/lib/chain-book";
import { lastQuoteMs } from "@/lib/jup-sign";
import { lastBuildMs } from "@/lib/solana-pay";
import { laneOf } from "@/lib/slot";
import { noticeOn } from "@/lib/notices";
import { knownSymbol, pullSymbol, realSymbol } from "@/lib/mint-name";
import { tradeStatus, type TradeFill } from "@/lib/trade-log";

type Land = "wait" | "landed" | "rejected" | "unconfirmed";

/** The receipt after a signature. Success is the chain, not the tap. */
export function FillPaint() {
  const [fill, setFill] = useState<TradeFill | null>(null);
  const [land, setLand] = useState<Land>("wait");
  const [line, setLine] = useState("");
  const [copied, setCopied] = useState(false);
  const [named, setNamed] = useState("");
  const navigate = useNavigate();
  useEffect(() => onTradesFromDetail(setFill), []);
  useEffect(() => {
    if (!fill) return;
    const have = realSymbol(fill.receivedAsset) || realSymbol(fill.symbol) || knownSymbol(fill.mint);
    setNamed(have);
    if (have || !fill.mint) return;
    let live = true;
    void pullSymbol(fill.mint).then((name) => {
      if (live && name) setNamed(name);
    });
    return () => {
      live = false;
    };
  }, [fill]);
  useEffect(() => {
    if (!fill) return;
    const known = tradeStatus(fill.signature);
    setLand(known?.state || "wait");
    setLine(known?.line || "");
    setCopied(false);
    const on = (ev: Event) => {
      const detail = (ev as CustomEvent<{ signature?: string; state?: Land; line?: string }>).detail;
      if (!detail || detail.signature !== fill.signature || !detail.state) return;
      setLand(detail.state);
      setLine(detail.line || "");
    };
    window.addEventListener("senda-trade-status", on);
    return () => window.removeEventListener("senda-trade-status", on);
  }, [fill]);
  if (!fill) return null;
  const send = fill.side === "send";
  const verb = fill.side === "sell" ? "Sold" : send ? "Paid" : "Bought";
  const face = named || realSymbol(fill.receivedAsset) || realSymbol(fill.symbol) || "the token";
  const pair = fill.title && !/token/i.test(fill.title) ? fill.title : fill.paidAsset && face ? `${fill.paidAsset} → ${face}` : "";
  const paidAsset = fill.paidAsset || (send ? fill.symbol : "USDC");
  const when = new Date(fill.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const big = fill.usd > 0 ? `${fill.usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${send ? face : "USD"}` : fill.paidUi && fill.paidUi > 0 ? `${trim(fill.paidUi)} ${paidAsset}` : face;
  const got = fill.qty && fill.qty > 0 ? `${trim(fill.qty)} ${face}` : send ? big : face;
  const paid = fill.paidUi && fill.paidUi > 0 ? `${trim(fill.paidUi)} ${paidAsset}` : fill.usd > 0 ? `$${fill.usd.toFixed(2)}` : "—";
  const who = fill.to ? (fill.to.length > 16 ? `${fill.to.slice(0, 4)}…${fill.to.slice(-4)}` : fill.to) : "This wallet";
  const safe = isSig(fill.signature);
  const scan = solscanTx(fill.signature);
  const timed = send ? lastBuildMs() : lastQuoteMs();
  const title = land === "landed" ? (send ? "Payment successful" : fill.side === "sell" ? "Sold" : "Bought") : land === "rejected" ? "The chain rejected it" : land === "unconfirmed" ? "Not confirmed" : "Waiting on the chain";
  const note =
    land === "landed"
      ? "The chain has it. The signature is the Solscan record."
      : land === "rejected"
        ? line || "The chain rejected the transaction. Do not send it again."
        : line || "The wallet signed. The chain has not confirmed it. Do not send it again.";
  const again = () => {
    setFill(null);
    void navigate({ to: send ? "/payments" : "/invest" });
  };
  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-[#05060a] px-3 py-3 text-white" role="dialog" aria-label="Payment confirmation">
      <div className="metal-glass mx-auto flex min-h-[calc(100dvh-1.5rem)] w-full max-w-md flex-col rounded-[28px] px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p className="text-center text-sm text-white/70">
          {verb} {big}
        </p>
        <div className={`mx-auto mt-8 grid size-[88px] place-items-center rounded-full border ${land === "rejected" ? "border-white/40 bg-white/10" : "border-[#d6ff4a]/70 bg-[#d6ff4a]/10 shadow-[0_0_36px_rgba(214,255,74,0.28)]"}`}>
          <Check className={`size-9 ${land === "rejected" ? "text-white" : "text-[#d6ff4a]"}`} strokeWidth={2.4} />
        </div>
        <h1 className="mt-5 text-center text-[28px] font-semibold tracking-tight">{title}</h1>
        {pair ? <p className="mt-1 text-center text-sm text-white/55">{pair}</p> : null}
        <p className="mt-2 text-center font-mono text-4xl tabular-nums tracking-tight">{big}</p>
        <p className="mt-2 text-center text-sm text-white/45">{note}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          {fill.paidAsset && fill.paidAsset !== face ? (
            <>
              <MarkFace symbol={fill.paidAsset} size={36} />
              <span className="text-white/40">→</span>
              <MarkFace symbol={face} mint={fill.mint} size={36} />
            </>
          ) : (
            <MarkFace symbol={face} mint={fill.mint} size={40} />
          )}
        </div>
        <dl className="mt-6 border-t border-white/10">
          <Line k="To" v={who} />
          <Line k="You paid" v={paid} />
          <Line k="You received" v={got} />
          <Line k="Paid with" v={paidAsset} />
          {fill.route ? <Line k="Route" v={fill.route} /> : null}
          {fill.solFee != null ? <Line k="Network" v={`${fill.solFee.toFixed(6)} SOL`} /> : null}
          {timed > 0 ? <Line k={send ? "Built" : "Quoted"} v={`${timed} ms · ${laneOf(timed) === "desk" ? "under 200" : laneOf(timed) === "slot" ? "under 215" : "the road"}`} /> : null}
          <Line k="When" v={when} />
          <div className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm">
            <dt className="text-white/45">Order</dt>
            <dd className="flex items-center gap-2 font-mono text-[12px]">
              {safe ? `${fill.signature.slice(0, 8)}…${fill.signature.slice(-6)}` : "—"}
              {safe ? (
                <button
                  type="button"
                  aria-label="Copy the signature"
                  onClick={() => {
                    void navigator.clipboard.writeText(fill.signature).then(() => setCopied(true));
                  }}
                  className="grid size-8 place-items-center rounded-full bg-white/10"
                >
                  <Copy className="size-3.5" />
                </button>
              ) : null}
            </dd>
          </div>
        </dl>
        {copied ? <p className="mt-2 text-right text-[11px] text-[#d6ff4a]">Signature copied.</p> : null}
        {safe ? (
          <a href={scan} target="_blank" rel="noreferrer" className="mt-6 block break-all text-center font-mono text-[12px] text-[#d6ff4a] underline">
            {scan}
          </a>
        ) : null}
        <button type="button" onClick={() => setFill(null)} className="mt-3 h-12 rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#10140a]">
          Done
        </button>
        <button type="button" onClick={again} disabled={land === "wait"} className="mt-2 h-12 rounded-full bg-white/10 text-sm font-semibold disabled:opacity-40">
          {send ? "Send another" : "Trade again"}
        </button>
      </div>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm">
      <dt className="text-white/45">{k}</dt>
      <dd className="max-w-[14rem] truncate text-right font-mono">{v}</dd>
    </div>
  );
}

function trim(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: n >= 1 ? 4 : 6 });
}

function ping(fill: TradeFill) {
  if (!noticeOn()) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const verb = fill.title || (fill.side === "sell" ? `Sold ${fill.symbol}` : fill.side === "send" ? `Sent ${fill.symbol}` : `Bought ${fill.symbol}`);
  try {
    new Notification(verb, { body: fill.usd > 0 ? `$${fill.usd.toFixed(2)}` : fill.symbol });
  } catch {
    /* this browser refused the banner */
  }
}

function onTradesFromDetail(setFill: (row: TradeFill) => void) {
  const fn = (ev: Event) => {
    const row = (ev as CustomEvent<TradeFill>).detail;
    if (row?.signature && isSig(row.signature)) {
      setFill(row);
      if (Date.now() - (row.at || 0) < 20_000) ping(row);
    }
  };
  window.addEventListener("senda-trade", fn);
  return () => window.removeEventListener("senda-trade", fn);
}
