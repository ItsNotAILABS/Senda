import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listTakes, RAIL_BPS, usdcFeeAccount, type FeeTake } from "@/lib/desk-fee";
import { listPace, type Pace } from "@/lib/pace";

export const Route = createFileRoute("/books/fees")({
  component: Page,
});

function Page() {
  const [rows, setRows] = useState<FeeTake[]>([]);
  const [chain, setChain] = useState<{ sig: string; at: number }[]>([]);
  const [pace, setPace] = useState<Pace[]>([]);
  const account = usdcFeeAccount();
  useEffect(() => {
    setRows(listTakes());
    setPace(listPace());
    void fetch("https://solana-rpc.publicnode.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getSignaturesForAddress", params: [account, { limit: 25 }] }),
    })
      .then((res) => res.json())
      .then((body: { result?: { signature: string; blockTime: number | null }[] }) => {
        setChain((body.result || []).map((row) => ({ sig: row.signature, at: (row.blockTime || 0) * 1000 })));
      })
      .catch(() => undefined);
  }, [account]);
  const total = rows.reduce((sum, row) => sum + row.usd, 0);
  const byLane = new Map<string, number>();
  for (const row of rows) byLane.set(row.lane, (byLane.get(row.lane) || 0) + row.usd);
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-8 text-white">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Fees</p>
      <h1 className="mt-2 font-display text-4xl tracking-tight">What the desk took</h1>
      <p className="mt-3 text-[17px] leading-8 text-white/70">This browser. A signature that paid the fee account is a line. A quote that was only looked at is not.</p>
      <p className="mt-6 font-mono text-4xl tabular-nums">${total.toFixed(4)}</p>
      <p className="mt-1 text-sm text-white/45">{rows.length} takes</p>
      <div className="mt-6 border-t border-white/10">
        {[...byLane.entries()].map(([lane, usd]) => (
          <div key={lane} className="flex items-baseline justify-between border-b border-white/10 py-3 text-sm">
            <span>{lane}</span>
            <span className="font-mono">${usd.toFixed(4)}</span>
          </div>
        ))}
      </div>
      <h2 className="mt-10 font-display text-2xl">The schedule</h2>
      <div className="mt-4 border-t border-white/10 text-sm">
        {[
          ["Market buy", "0.10%"],
          ["Limit, stop, TWAP, DCA", "0.05%"],
          ["Market sell", "0"],
          ["Send, card, work", "0.10%"],
          ["Leave Solana, Standard", `${(RAIL_BPS.standard / 100).toFixed(2)}%`],
          ["Leave Solana, Faster", `${(RAIL_BPS.faster / 100).toFixed(2)}%`],
          ["Leave Solana, Fastest", `${(RAIL_BPS.fastest / 100).toFixed(2)}%`],
          ["Our DLMM", "0.25% to the position"],
        ].map(([name, rate]) => (
          <div key={name} className="flex justify-between border-b border-white/10 py-3">
            <span className="text-white/70">{name}</span>
            <span className="font-mono">{rate}</span>
          </div>
        ))}
      </div>
      <ul className="mt-8 space-y-3">
        {rows.map((row) => (
          <li key={row.signature} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-white/55">{row.lane} · {row.bps} bps</span>
            <span className="font-mono">${row.usd.toFixed(4)}</span>
          </li>
        ))}
      </ul>
      <h2 className="mt-10 font-display text-2xl">Calls</h2>
      <p className="mt-2 text-sm text-white/55">The last chain read and the last tape on this browser.</p>
      <ul className="mt-3 space-y-2">
        {pace.map((row) => (
          <li key={row.name} className="flex justify-between text-sm">
            <span className="text-white/60">{row.name}</span>
            <span className="font-mono">{row.ms} ms</span>
          </li>
        ))}
      </ul>
      <h2 className="mt-10 font-display text-2xl">The fee account</h2>
      <p className="mt-2 break-all font-mono text-xs text-white/45">{account}</p>
      <ul className="mt-4 space-y-2">
        {chain.map((row) => (
          <li key={row.sig}>
            <a className="font-mono text-xs text-white/70" href={`https://solscan.io/tx/${row.sig}`} target="_blank" rel="noreferrer">{row.sig.slice(0, 18)}…</a>
          </li>
        ))}
      </ul>
    </main>
  );
}
