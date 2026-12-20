import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { armPro, loadPro, PRO_USES } from "@/lib/pro-desk";
import { RELEASE } from "@/lib/release";

export const Route = createFileRoute("/pro")({
  component: ProPage,
});

function ProPage() {
  const [on, setOn] = useState(() => Boolean(loadPro()?.armed));
  const [clip, setClip] = useState(() => loadPro()?.maxTradeUsd ?? 0);
  return (
    <AppShell>
      <div className="space-y-3 px-3 py-3 lg:px-4">
        <section className="glass-sheet rounded-[28px] p-5">
          <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Senda {RELEASE}</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Pro</h1>
          <p className="mt-2 text-sm text-white/55">Pro is armed on this phone. It is not a charge. The wallet still signs. Senda does not hold the key.</p>
          <button
            type="button"
            onClick={() => {
              const row = armPro();
              setOn(true);
              setClip(row.maxTradeUsd);
            }}
            className="gloss-yellow mt-4 min-h-12 w-full rounded-full text-sm font-semibold"
          >
            {on ? `Pro is on · $${clip} agent clip` : "Arm Pro"}
          </button>
        </section>
        <ul className="space-y-2">
          {PRO_USES.map((row) => (
            <li key={row.name} className="rounded-[22px] border border-white/10 bg-[#10131c] px-4 py-3">
              <p className="text-sm font-semibold">{row.name}</p>
              <p className="mt-1 text-sm text-white/50">{row.line}</p>
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  );
}
