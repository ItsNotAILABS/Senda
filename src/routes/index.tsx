import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { PhoneHome } from "@/components/phone-home";
import type { LiveCoin } from "@/lib/coin-tape";
import { loadHeadlines, type Headline } from "@/lib/headlines";
import { getHouse, type HouseListing } from "@/lib/sol-house";
import { loadPulse, type TapeRow } from "@/lib/universe";

function cap<T>(work: Promise<T>, fallback: T, ms = 2500): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

function trendOf(tape: TapeRow[]): LiveCoin[] {
  return [...tape]
    .filter((row) => row.price > 0)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 12)
    .map((row) => ({
      id: row.mint,
      symbol: row.symbol,
      name: row.symbol,
      price: row.price,
      change: row.change,
      icon: row.icon || "",
      decimals: 6,
      liq: row.liquidity,
      volume: row.volume,
    }));
}

export const Route = createFileRoute("/")({
  loader: async () => {
    const names = cap(getHouse().catch(() => [] as HouseListing[]), [] as HouseListing[]);
    const tape = cap(
      loadPulse()
        .then((pulse) => pulse.rows)
        .catch(() => [] as TapeRow[]),
      [] as TapeRow[],
    );
    const news = cap(loadHeadlines().catch(() => [] as Headline[]), [] as Headline[]);
    const [house, rows, wire] = await Promise.all([names, tape, news]);
    return { names: house, tape: rows, news: wire.slice(0, 12), trend: trendOf(rows) };
  },
  staleTime: 60 * 1000,
  pendingMs: 20_000,
  component: Home,
  errorComponent: HomeError,
});

function Home() {
  const data = Route.useLoaderData();
  return (
    <AppShell>
      <PhoneHome seedTape={data.tape} seedTrend={data.trend} seedNews={data.news} />
    </AppShell>
  );
}

function HomeError({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "The book did not load.";
  return (
    <AppShell>
      <p className="px-6 py-10 text-sm text-down">{message}</p>
    </AppShell>
  );
}
