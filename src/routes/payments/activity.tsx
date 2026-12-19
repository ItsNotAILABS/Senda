import { createFileRoute } from "@tanstack/react-router";
import { SendView } from "@/components/desk-views";
import { WalletReceiptSync } from "@/components/wallet-receipt-sync";
import { WalletActivityTimeline } from "@/components/wallet-activity-timeline";
import { AgentTreasuryStatus } from "@/components/agent-treasury-status";
export const Route = createFileRoute("/payments/activity")({
  component: Page,
});

function Page() {
  return <section className="space-y-4"><SendView page="activity" /><WalletActivityTimeline /><WalletReceiptSync /><AgentTreasuryStatus /></section>;
}
