import { Link, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/payments/zelle")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <main className="px-4 py-6">
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Moved</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">The drill is on Devnet</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">This was a devnet drill. It does not pay a bank. It does not sit on Pay anymore.</p>
        <Link to="/devnet" hash="drill" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">
          Open the drill
        </Link>
      </main>
    </AppShell>
  );
}
