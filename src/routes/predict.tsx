import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/predict")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <div className="space-y-3 px-3 py-4 lg:px-4">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Predictions</p>
        <h1 className="text-3xl tracking-tight">The live books</h1>
        <p className="max-w-xl text-sm text-white/55">Solana is the book you sign. Kalshi and Polymarket are their ladders. This is not a game. Senda does not hold the contract.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link to="/invest" search={{ desk: "kalshi", tape: "solana" }} className="rounded-2xl border border-white/10 bg-[#10131c] p-4">
            <p className="text-lg font-semibold">Solana</p>
            <p className="mt-1 text-sm text-white/50">Outcome tokens. Phantom signs the swap.</p>
          </Link>
          <Link to="/invest" search={{ desk: "kalshi", tape: "kalshi" }} className="rounded-2xl border border-white/10 bg-[#10131c] p-4">
            <p className="text-lg font-semibold">Kalshi</p>
            <p className="mt-1 text-sm text-white/50">Their public ladder. A click here does not place the bet.</p>
          </Link>
          <Link to="/invest" search={{ desk: "poly" }} className="rounded-2xl border border-white/10 bg-[#10131c] p-4">
            <p className="text-lg font-semibold">Polymarket</p>
            <p className="mt-1 text-sm text-white/50">Their book. A click here does not place the bet.</p>
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
