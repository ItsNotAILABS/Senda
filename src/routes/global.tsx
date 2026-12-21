import { Link, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/global")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <main className="px-4 pt-3 pb-8">
        <p className="text-[13px] text-white/40">Two desks</p>
        <h1 className="mt-1 text-[34px] leading-none font-semibold tracking-tight">Not the same page</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">World is places and the naira token. The book is cash-out. Neither one quotes the other.</p>
        <ul className="mt-5">
          <li>
            <Link to="/world" className="flex items-center gap-3 border-b border-white/8 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold">World</span>
                <span className="block text-[12px] text-white/40">Places, send, cNGN, pickup</span>
              </span>
              <span className="text-white/30">›</span>
            </Link>
          </li>
          <li>
            <Link to="/payments/house" className="flex items-center gap-3 border-b border-white/8 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold">The book</span>
                <span className="block text-[12px] text-white/40">Rosis, US ACH, Nigeria. You sign USDC.</span>
              </span>
              <span className="text-white/30">›</span>
            </Link>
          </li>
        </ul>
      </main>
    </AppShell>
  );
}

