import { createFileRoute } from "@tanstack/react-router";
import { SendaWallet } from "@/components/senda-wallet";
import { SpendLimit } from "@/components/spend-limit";
import { CofferLaunchPanel } from "@/components/coffer-launch-panel";
import { VaultWallet } from "@/components/vault-wallet";

export const Route = createFileRoute("/vault/coffer")({
  component: Page,
});

function Page() {
  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <header className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Coffer</p>
        <h1 className="mt-1 text-3xl tracking-tight">The limit and the addresses</h1>
        <p className="mt-2 text-sm text-white/50">This is the wallet tab. A Senda account, a hold, the spend limit, and the devnet desk sit here. The key is not printed on this page. An agent can be assigned one of these addresses. It still cannot sign for you.</p>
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
      <SpendLimit />
      <SendaWallet />
      <CofferLaunchPanel />
      <VaultWallet />
    </main>
  );
}
