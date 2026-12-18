import { createFileRoute } from "@tanstack/react-router";
import { PortfolioView } from "@/components/desk-views";
import { VaultMarket } from "@/components/vault-market";

export const Route = createFileRoute("/vault/")({
  component: Page,
});

function Page() {
  return (
    <div>
      <PortfolioView view="all" />
      <div className="px-3 pb-8">
        <VaultMarket />
      </div>
    </div>
  );
}
