import { useEffect, useState } from "react";
import { toast } from "sonner";
import { routeFor } from "@/lib/route-field";
import { previewFill } from "@/lib/fill-quote";
import { connectPhantom } from "@/lib/phantom";
import { signingAddress } from "@/lib/wallets";
import { runPrestock } from "@/lib/prestock";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

export function FillButton({
  mint,
  usd = 10,
  side = "buy",
  price,
  label,
  className,
  symbol = "",
}: {
  mint: string;
  usd?: number;
  side?: "buy" | "sell";
  price?: number;
  label: string;
  className?: string;
  symbol?: string;
}) {
  const wallet = useWallet();
  const [busy, setBusy] = useState(false);

  async function go() {
    if (mint.length < 32) {
      toast.error("That name has no on-chain mint.");
      return;
    }
    setBusy(true);
    try {
      const existing = signingAddress() || wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address || "";
      const owner = existing || (await connectPhantom());
      if (!existing) {
        const linked = wallet.linkChain(owner, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "Could not keep the address.");
      }
      const preview = await previewFill({ mint, usd, side, price, symbol });
      if (preview.impact > 5) throw new Error(`Price impact is ${preview.impact.toFixed(1)}%. Nothing was sent.`);
      const done = await runPrestock({ owner, mint, side, usd, price, symbol: symbol || undefined, desk: "trade" });
      toast.success(`${preview.line}. ${done.signature.slice(0, 8)}…`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The swap did not send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" disabled={busy} onClick={() => void go()} className={className}>
      {busy ? "Waiting for the wallet…" : label}
    </button>
  );
}

export function TradePad({ mint, price, symbol }: { mint: string; price: number; symbol: string }) {
  const [usd, setUsd] = useState(25);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [lane, setLane] = useState("");
  const sized = [10, 25, 50, 100];
  useEffect(() => {
    if (mint.length < 32 || !(usd > 0)) return;
    let on = true;
    routeFor({ data: { mint, usd, side } })
      .then((row) => {
        if (!on || !row.best) return;
        const hops = row.best.hops.filter(Boolean).slice(0, 3).join(" · ");
        const field = row.protocols > 0 ? `${row.protocols.toLocaleString("en-US")} protocols · ${row.chains} chains` : "";
        setLane([row.best.venue, hops, field].filter(Boolean).join(" · "));
      })
      .catch(() => on && setLane(""));
    return () => {
      on = false;
    };
  }, [mint, usd, side]);
  return (
    <div className="mt-4 rounded-[22px] border border-white/10 bg-[#101114] p-4">
      <div className="flex gap-2">
        {(["buy", "sell"] as const).map((next) => (
          <button key={next} type="button" onClick={() => setSide(next)} className={`min-h-11 flex-1 rounded-full text-sm font-semibold ${side === next ? (next === "buy" ? "bg-[#c6f56a] text-black" : "bg-[#ff5d73] text-black") : "bg-white/10 text-white"}`}>
            {next === "buy" ? "Buy" : "Sell"}
          </button>
        ))}
      </div>
      <p className="mt-4 font-mono text-4xl tabular-nums">${usd}</p>
      <p className="mt-1 text-sm text-white/50">{side === "buy" ? "You pay this. It is the most this trade spends." : "You sell this much of the holding."}</p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {sized.map((n) => (
          <button key={n} type="button" onClick={() => setUsd(n)} className={`min-h-11 rounded-full text-sm font-semibold ${usd === n ? "bg-white text-black" : "bg-white/10"}`}>
            ${n}
          </button>
        ))}
      </div>
      <p className="mt-3 font-mono text-xs text-white/40">{symbol} · {price > 0 ? `$${price.toLocaleString("en-US", { maximumFractionDigits: price >= 1 ? 2 : 4 })}` : "No price"}{lane ? ` · ${lane}` : ""}</p>
      <FillButton
        mint={mint}
        usd={usd}
        side={side}
        price={price}
        symbol={symbol}
        label={side === "buy" ? `Buy ${symbol} · $${usd}` : `Sell ${symbol} · $${usd}`}
        className="mt-3 min-h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40"
      />
    </div>
  );
}
