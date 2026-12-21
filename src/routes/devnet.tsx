import { useEffect, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { AgentPanel } from "@/components/advisors/agent-panel";
import { ZelleDesk } from "@/components/zelle-desk";
import { checkParallaxDevnet, PARALLAX_CLUSTER, PARALLAX_RPC } from "@/lib/parallax-devnet";

export const Route = createFileRoute("/devnet")({
  component: Page,
});

type Tab = "wallet" | "drill" | "check";

function Page() {
  const [tab, setTab] = useState<Tab>("wallet");
  const [usd, setUsd] = useState("5");
  const [impact, setImpact] = useState("0.4");
  const [budget, setBudget] = useState("20");
  const [note, setNote] = useState("");

  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    if (hash === "drill" || hash === "check" || hash === "wallet") setTab(hash);
  }, []);

  function open(next: Tab) {
    setTab(next);
    window.history.replaceState(null, "", `#${next}`);
  }

  return (
    <AppShell>
      <div className="px-3 py-3">
        <p className="font-mono text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Devnet</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Devnet</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">
          Every devnet tool is on this tab. The key made here spends devnet only. Mainnet still asks Phantom or Coffer. A faucet does not fund a launch, and it does not spend the wallet you trade with.
        </p>
        <div className="mt-3 flex gap-2">
          {(
            [
              ["wallet", "Wallet"],
              ["drill", "Drill"],
              ["check", "Check"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => open(id)}
              className={tab === id ? "min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black" : "min-h-11 rounded-full border border-white/15 px-4 text-sm font-semibold"}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "wallet" ? (
          <div className="mt-3">
            <p className="mb-3 max-w-xl text-sm text-white/45">
              The program read stays on <Link to="/wallets/activity" className="underline">Activity</Link>. It is devnet SOL. Baskets has no devnet address, so that record stays off. A mainnet mint is <Link to="/launch" className="underline">Launch</Link>, and that signature is not this faucet.
            </p>
            <AgentPanel />
          </div>
        ) : null}
        {tab === "drill" ? (
          <div className="mt-3">
            <p className="mb-3 max-w-xl text-sm text-white/45">This is a devnet drill. It does not pay a bank, and it does not sign mainnet USDC.</p>
            <ZelleDesk />
          </div>
        ) : null}
        {tab === "check" ? (
          <section className="mt-3 rounded-[22px] border border-white/10 bg-[#10131c] p-5">
            <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Parallax · {PARALLAX_CLUSTER}</p>
            <h2 className="mt-1 text-lg font-semibold">A devnet check. Not a trade.</h2>
            <p className="mt-1 text-sm text-white/55">Size, impact, budget. This only accepts {PARALLAX_CLUSTER}. It does not sign and it does not move USDC. RPC {PARALLAX_RPC}.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <input value={usd} onChange={(e) => setUsd(e.target.value)} aria-label="Devnet size" inputMode="decimal" className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
              <input value={impact} onChange={(e) => setImpact(e.target.value)} aria-label="Devnet impact" inputMode="decimal" className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
              <input value={budget} onChange={(e) => setBudget(e.target.value)} aria-label="Devnet budget" inputMode="decimal" className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
            </div>
            <button
              type="button"
              onClick={() => setNote(checkParallaxDevnet({ cluster: PARALLAX_CLUSTER, usd: Number(usd), impact: Number(impact), budget: Number(budget) }).why)}
              className="mt-3 min-h-12 w-full rounded-full bg-white/10 text-sm font-semibold"
            >
              Run the check
            </button>
            {note ? <p className="mt-2 text-sm text-white/70">{note}</p> : null}
          </section>
        ) : null}
      </div>
    </AppShell>
  );
}
