import { createFileRoute } from "@tanstack/react-router";
import { SendaWallet } from "@/components/senda-wallet";
import { SpendLimit } from "@/components/spend-limit";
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
        <p className="mt-2 text-sm text-white/50">The key stays at Coffer. This page does not print it. A build over the limit is refused before the key is opened.</p>
      </header>
      <SpendLimit />
      <SendaWallet />
      <VaultWallet />
    </main>
  );
}
