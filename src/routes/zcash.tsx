import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { CiceroConnect } from "@/components/cicero-connect";
import { readZcashInfra } from "@/lib/zcash-infra";

export const Route = createFileRoute("/zcash")({
  loader: () => readZcashInfra(),
  staleTime: 30_000,
  component: Page,
});

function Page() {
  const tip = Route.useLoaderData();
  return (
    <AppShell>
      <div className="px-3 py-3">
        <p className="font-mono text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Zcash</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Zcash</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">
          This phone is the account. It does not hold a Zcash key. Connect the wallet you already use. A payment asks that wallet. Senda does not send the ZEC.
        </p>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80">{tip.line}</p>
        <div className="mt-4">
          <CiceroConnect />
        </div>
      </div>
    </AppShell>
  );
}
