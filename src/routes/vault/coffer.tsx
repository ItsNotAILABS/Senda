import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PortfolioNav } from "@/components/portfolio-nav";
import { SendaWallet } from "@/components/senda-wallet";
import { SpendLimit } from "@/components/spend-limit";
import { VaultWallet } from "@/components/vault-wallet";
import { listCofferWallets, type CofferListed } from "@/lib/coffer";
import { solBalance } from "@/lib/coffer-setting";

export const Route = createFileRoute("/vault/coffer")({
  component: Page,
});

function Page() {
  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <header className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Portfolio · Agent account</p>
        <h1 className="mt-1 text-3xl tracking-tight">The agent account</h1>
        <p className="mt-2 text-sm text-white/50">Coffer holds these addresses. The key is not printed here, and an agent still cannot sign your Phantom. A build over the nest cap is refused before a key opens.</p>
        <div className="mt-3">
          <PortfolioNav current="agents" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {[
            ["Senda", "Your account on this desk"],
            ["Hold", "A second address, same login"],
            ["Limit", "A send over it is refused"],
            ["Desk", "The devnet key, draw closed unless opened"],
          ].map(([title, line]) => (
            <div key={title} className="rounded-2xl bg-black/30 px-3 py-2">
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-[11px] text-white/45">{line}</p>
            </div>
          ))}
        </div>
      </header>
      <AgentBook />
      <SpendLimit />
      <SendaWallet />
      <VaultWallet />
    </main>
  );
}

function AgentBook() {
  const [rows, setRows] = useState<CofferListed[] | null>(null);
  const [sol, setSol] = useState<Record<string, number>>({});
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    listCofferWallets()
      .then(async (list) => {
        if (!live) return;
        setRows(list);
        const next: Record<string, number> = {};
        await Promise.all(
          list.slice(0, 16).map(async (row) => {
            next[row.id] = await solBalance(row.address, row.network).catch(() => 0);
          }),
        );
        if (live) setSol(next);
      })
      .catch((error) => {
        if (live) setErr(error instanceof Error ? error.message : "Coffer did not answer.");
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <section className="glass-dark rounded-[22px] p-4">
      <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Held at Coffer</p>
      <h2 className="mt-1 text-2xl tracking-tight">One account. Every agent wallet.</h2>
      <p className="mt-2 text-sm leading-relaxed text-white/50">The book is read from Coffer with the line already on this host. Nothing asks you to paste a key. Pro starts at $50 after you sign the grant, and it can be set to $100. The nest cap is separate: 0.5 SOL, or 500 USDC, and a larger build does not open.</p>
      {err ? <p className="mt-3 text-sm text-[#ff5d73]">{err}</p> : null}
      {rows == null && !err ? <p className="mt-3 text-sm text-white/45">Reading Coffer.</p> : null}
      {rows && rows.length === 0 ? <p className="mt-3 text-sm text-white/45">Coffer returned no wallet. The treasury note on this host has no Coffer line, or the book is empty. No key was invented.</p> : null}
      <ul className="mt-3 flex flex-col gap-2">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="rounded-2xl border border-white/10 px-3 py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold">{row.label}</span>
              <span className="font-mono text-xs text-[#d7e36a]">{sol[row.id] == null ? "…" : `${sol[row.id].toFixed(4)} SOL`}</span>
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-white/45">{row.address}</p>
            <p className="mt-1 text-[11px] text-white/35">{row.type} · {row.network === "mainnet-beta" ? "mainnet" : "devnet"}</p>
          </li>
        ))}
      </ul>
      <Link to="/agents" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-[#d7e36a]">Open Agent Studio</Link>
    </section>
  );
}
