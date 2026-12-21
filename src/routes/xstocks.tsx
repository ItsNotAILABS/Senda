import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { EquitiesDesk } from "@/components/equities-desk";
import { TabLead } from "@/components/tab-lead";
import { getEquityBook } from "@/lib/equities";
import { routeLaw } from "@/lib/route-law";

export const Route = createFileRoute("/xstocks")({
  loader: () => getEquityBook(),
  component: XStocksPage,
});

function XStocksPage() {
  const book = Route.useLoaderData();
  return (
    <AppShell>
      <div className="px-3 pt-3 lg:px-4">
        <TabLead
          kicker="xStocks"
          title="Stocks and ETFs."
          accent=""
          line={`Priced names sit first. Halted names sit at the bottom. ${routeLaw().line}`}
          live={["ETFs", "Single stocks", "The route"]}
          coming={["A named contract that holds the shares"]}
        />
      </div>
      <EquitiesDesk book={book} />
    </AppShell>
  );
}
