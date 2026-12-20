import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { listTrades, onTrades, type TradeFill } from "@/lib/trade-log";

export const Route = createFileRoute("/ledger")({
  component: Page,
});

function money(row: TradeFill): string {
  if (row.usd > 0) return `$${row.usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (row.paidUi && row.paidAsset) return `${row.paidUi} ${row.paidAsset}`;
  return "—";
}

function when(at: number): string {
  return new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function Page() {
  return (
    <AppShell>
      <Ledger />
    </AppShell>
  );
}

function Ledger() {
  const [rows, setRows] = useState<TradeFill[]>([]);
  useEffect(() => {
    const read = () => setRows(listTrades());
    read();
    return onTrades(read);
  }, []);
  const bought = rows.filter((row) => row.side !== "send").reduce((sum, row) => sum + (row.usd || 0), 0);
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-4">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Ledger</p>
      <h1 className="mt-1 text-3xl tracking-tight">What this wallet signed</h1>
      <p className="mt-2 text-sm text-white/50">A swap, a USDC send, a SOL send, and an agent move land here after the signature. A card charge does not. Another phone does not.</p>
      <div className="glass-dark mt-4 grid grid-cols-2 gap-2 rounded-[22px] p-4">
        <div>
          <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Signed</p>
          <p className="mt-1 font-mono text-2xl tabular-nums">{rows.length}</p>
        </div>
        <div>
          <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Traded</p>
          <p className="mt-1 font-mono text-2xl tabular-nums">${bought.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="mt-6 text-sm text-white/45">Nothing signed on this phone yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.signature} className="glass-dark rounded-[20px] px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-semibold">{row.title || row.symbol}</p>
                <p className="shrink-0 font-mono text-sm tabular-nums">{money(row)}</p>
              </div>
              <p className="mt-1 text-[11px] text-white/40">
                {row.side} · {when(row.at)}
                {row.route ? ` · ${row.route}` : ""}
              </p>
              <a href={`https://solscan.io/tx/${row.signature}`} target="_blank" rel="noreferrer" className="mt-1 block font-mono text-[11px] text-[#d6ff3a]">
                {row.signature.slice(0, 8)}…{row.signature.slice(-6)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
