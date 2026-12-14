import { createFileRoute } from "@tanstack/react-router";
import { SendView } from "@/components/desk-views";
import { WalletReceiptSync } from "@/components/wallet-receipt-sync";
export const Route = createFileRoute("/payments/activity")({
  component: Page,
});

function Page() {
  return <section className="space-y-4"><SendView page="activity" /><WalletReceiptSync /></section>;
}
