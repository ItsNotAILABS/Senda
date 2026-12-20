import { useEffect, useState } from "react";
import { TokenMark } from "@/components/token-mark";
import { FillButton } from "@/components/fill-button";
import { ExtraRails } from "@/components/extra-rails";
import { impactPct, quoteJup, type JupQuote } from "@/lib/jup-exec";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import { formatRawAmount } from "@/lib/jup-quote-intent.mjs";
import { cn } from "@/lib/utils";

const CHIPS = [10, 25, 100, 500];

export function JupBoard({ names }: { names: HouseListing[] }) {
  const [usd, setUsd] = useState(25);
  return (
    <div className="pb-8">
      <header className="px-4 pt-2">
        <p className="text-sm text-muted">Spot · Jupiter</p>
        <h2 className="mt-1 font-display text-3xl tracking-tight">Fill on the live book</h2>
        <p className="mt-2 text-sm text-muted">
          Senda is agent. Quote from Jupiter, swap USDC ↔ the PreStock mint. We don’t take the other side. Fee is the
          DEX’s.
        </p>
      </header>
      <div className="mt-3 flex gap-1 px-4">
        {CHIPS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setUsd(n)}
            className={cn(
              "min-h-11 flex-1 rounded-full text-sm font-semibold",
              usd === n ? "bg-fg text-bg" : "bg-elevated text-muted",
            )}
          >
            ${n}
          </button>
        ))}
      </div>
      <ul className="mt-4 divide-y divide-border px-3">
        {names.map((s) => (
          <JupRow key={s.id} stock={s} usd={usd} />
        ))}
      </ul>
    </div>
  );
}

export function JupRow({ stock, usd, pane = false }: { stock: HouseListing; usd: number; pane?: boolean }) {
  const [quoted, setQuoted] = useState<{ key: string; value: JupQuote | { error: string } } | null>(null);
  const [side, setSide] = useState<"buy" | "sell">("buy");

  const quoteKey = `${stock.mint}:${usd}:${side}`;
  const q = quoted?.key === quoteKey ? quoted.value : null;

  useEffect(() => {
    let live = true;
    setQuoted(null);
    quoteJup({ data: { mint: stock.mint, usd, side } })
      .then((r) => {
        if (live) setQuoted({ key: quoteKey, value: r });
      })
      .catch(() => {
        if (live) setQuoted({ key: quoteKey, value: { error: "Quote failed." } });
      });
    return () => {
      live = false;
    };
  }, [stock.mint, usd, side, quoteKey]);

  const ok = q && !("error" in q);
  const tokenAmount = (raw: string, decimals: number | null | undefined) =>
    decimals == null ? "Precision unavailable" : formatRawAmount(raw, decimals);
  const paid = ok ? tokenAmount(q.inAmount, q.inputDecimals) : "—";
  const received = ok ? tokenAmount(q.outAmount, q.outputDecimals) : "—";
  const impact = ok ? impactPct(q) : 0;

  if (pane) {
    return (
      <div>
        <div className="grid grid-cols-2 gap-2 px-6">
          <button
            type="button"
            onClick={() => setSide("buy")}
            className={cn("min-h-10 rounded-lg text-sm font-semibold", side === "buy" ? "bg-up text-up-fg" : "bg-elevated")}
          >
            Buy
          </button>
          <button
            type="button"
            onClick={() => setSide("sell")}
            className={cn(
              "min-h-10 rounded-lg text-sm font-semibold",
              side === "sell" ? "bg-down text-down-fg" : "bg-elevated",
            )}
          >
            Sell
          </button>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2 px-6">
          <div className="rounded-lg bg-elevated px-3 py-2">
            <dt className="text-[11px] text-subtle">You pay</dt>
            <dd className="mt-1 font-mono text-sm tabular-nums">
              {!q ? "—" : "error" in q ? "—" : side === "buy" ? `${paid} USDC` : `${paid} ${stock.symbol}`}
            </dd>
          </div>
          <div className="rounded-lg bg-elevated px-3 py-2">
            <dt className="text-[11px] text-subtle">You get</dt>
            <dd className="mt-1 font-mono text-sm tabular-nums">
              {!q ? "—" : "error" in q ? "—" : side === "buy" ? `${received} ${stock.symbol}` : `${received} USDC`}
            </dd>
          </div>
          <div className="rounded-lg bg-elevated px-3 py-2">
            <dt className="text-[11px] text-subtle">Impact</dt>
            <dd className="mt-1 font-mono text-sm tabular-nums">{ok ? `${impact.toFixed(2)}%` : "—"}</dd>
          </div>
        </dl>
        {ok ? (
          <p className="mt-3 px-6 font-mono text-[11px] text-subtle">
            {q.route[0] || "Jupiter"}
            {q.route.length > 1 ? ` +${q.route.length - 1}` : ""} · slip {q.slippageBps} bps
          </p>
        ) : null}
        <div className="px-6">
          <p className="mt-2 text-xs text-subtle">Indicative only. The wallet checks a fresh order and the actual sell size separately.</p>
          <FillButton
            mint={stock.mint}
            usd={usd}
            side={side}
            price={stock.last}
            label={side === "buy" ? "Review buy in wallet" : "Review a separate sell in wallet"}
            className="mt-4 flex min-h-11 w-full items-center justify-center rounded-lg bg-accent text-sm font-semibold text-accent-fg"
          />
        </div>
      </div>
    );
  }

  return (
    <li className="py-4">
      <div className="flex items-start gap-3">
        <TokenMark stock={stock} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{stock.symbol}</p>
          <p className="font-mono text-[11px] text-subtle">
            last {formatUsd(stock.last)} · mark {formatUsd(stock.mark)} · {formatPremium(stock.premium)}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSide("buy")}
          className={cn("min-h-11 rounded-full text-xs font-semibold", side === "buy" ? "bg-up text-up-fg" : "bg-elevated")}
        >
          Buy
        </button>
        <button
          type="button"
          onClick={() => setSide("sell")}
          className={cn(
            "min-h-11 rounded-full text-xs font-semibold",
            side === "sell" ? "bg-down text-down-fg" : "bg-elevated",
          )}
        >
          Sell
        </button>
      </div>
      <p className="mt-2 text-sm">
        {!q ? (
          <span className="text-muted">Quoting Jupiter…</span>
        ) : "error" in q ? (
          <span className="text-down">{q.error}</span>
        ) : side === "buy" ? (
          <>
            {paid} USDC → <span className="font-semibold tabular-nums">{received}</span> {stock.symbol}
          </>
        ) : (
          <>
            {paid} {stock.symbol} → <span className="font-semibold tabular-nums">{received}</span> USDC
          </>
        )}
      </p>
      {ok ? (
        <p className="mt-1 font-mono text-[11px] text-subtle">
          {(q.route[0] || "Jupiter")}
          {q.route.length > 1 ? ` +${q.route.length - 1}` : ""} · impact {impact.toFixed(2)}% · slip {q.slippageBps} bps
        </p>
      ) : null}
      <p className="mt-2 text-xs text-subtle">Indicative only. Wallet review uses a fresh order, not this preview.</p>
      <FillButton
        mint={stock.mint}
        usd={usd}
        side={side}
        price={stock.last}
        label={side === "buy" ? "Review buy in wallet" : "Review a separate sell in wallet"}
        className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-fg"
      />
      <ExtraRails mint={stock.mint} symbol={stock.symbol} usd={25} side={side} price={stock.last} decimals={6} jupOut={0} />
      <p className="mt-2 break-all text-center font-mono text-[11px] text-subtle">{stock.mint}</p>
    </li>
  );
}
