import { useState } from "react";
import { SENDA_POLICY, formatAtoms, unlockSchedule } from "@/lib/senda-tokenomics.mjs";

export function SendaTokenomicsPanel() {
  const [month, setMonth] = useState(0);
  const schedule = unlockSchedule(SENDA_POLICY, month);
  const fmt = (amount: string) => formatAtoms(amount, SENDA_POLICY.decimals);
  const share = Number((BigInt(schedule.unlockedAtoms) * 10000n) / BigInt(schedule.supplyAtoms)) / 100;
  return (
    <section className="mb-8 rounded-3xl border border-white/10 bg-black/20 p-5 sm:p-7">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-emerald-400">SENDA TOKEN</p>
          <h2 className="mt-2 text-2xl font-semibold">One hundred million. Fixed issuance.</h2>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Proposed economics for the network. No mint address has been registered by this release.</p>
        </div>
        <span className="rounded-full border border-amber-500/40 px-3 py-1 text-xs text-amber-300">Infrastructure review · not issued</span>
      </header>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[["Genesis supply", fmt(schedule.supplyAtoms)], ["Planned unlocked", fmt(schedule.unlockedAtoms)], ["Planned locked", fmt(schedule.lockedAtoms)]].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-6">
        <label htmlFor="senda-unlock-month" className="flex justify-between text-sm"><span>30-day periods after genesis</span><strong>{month}</strong></label>
        <input id="senda-unlock-month" className="mt-2 w-full accent-emerald-400" type="range" min={0} max={48} value={month} onChange={(e) => setMonth(Number(e.target.value))} />
        <p className="mt-1 text-xs text-muted-foreground">{share.toFixed(2)}% eligible under the proposal; not measured circulating supply.</p>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-muted-foreground"><tr><th className="py-2">Allocation</th><th>Share</th><th>Unlocked</th><th>Cliff / end</th></tr></thead>
          <tbody>
            {schedule.allocations.map(a => (
              <tr key={a.id} className="border-t border-white/10">
                <th className="py-3 pr-3 font-medium">{a.label}</th><td className="pr-3">{a.bps / 100}%</td>
                <td className="pr-3 tabular-nums">{fmt(a.unlockedAtoms)} / {fmt(a.amountAtoms)}</td>
                <td>{a.cliffMonths} / {a.endMonths} mo</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 p-4"><strong>Network utility</strong><p className="mt-1 text-muted-foreground">Proposed optional service fees, API access and integration rewards. Existing USDC markets and payments stay independent.</p></div>
        <div className="rounded-xl border border-white/10 p-4"><strong>Issuance controls</strong><p className="mt-1 text-muted-foreground">Six decimals, no freeze authority, mint authority revoked at issuance. Treasury and vesting addresses require approval and verification.</p></div>
      </div>
    </section>
  );
}
