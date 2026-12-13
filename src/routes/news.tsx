import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { NewsWire } from "@/components/news-wire";

export const Route = createFileRoute("/news")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <main className="px-4 pt-[max(4.25rem,env(safe-area-inset-top))] pb-4 lg:mx-auto lg:max-w-5xl lg:px-8 lg:pt-8">
        <p className="text-[11px] tracking-[0.18em] text-[#d6ff4a] uppercase">News</p>
        <h1 className="mt-1 text-3xl tracking-tight">The wire</h1>
        <p className="mt-2 max-w-md text-sm text-white/45">Crypto, finance, and AI. A story opens here, with its picture. It does not leave the app.</p>
        <div className="mt-4">
          <NewsWire limit={40} />
        </div>
      </main>
    </AppShell>
  );
}
