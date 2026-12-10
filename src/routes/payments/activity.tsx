import {createFileRoute} from "@tanstack/react-router";
import {MoneyBar} from "@/components/money-bar";
import {WalletActivityTimeline} from "@/components/wallet-activity-timeline";
import {AgentTreasuryStatus} from "@/components/agent-treasury-status";
import {WalletReceiptSync} from "@/components/wallet-receipt-sync";
export const Route=createFileRoute("/payments/activity")({component:Page});
function Page(){
 return <section className="space-y-4">
  <MoneyBar/>
  <WalletActivityTimeline/>
  <WalletReceiptSync/>
  <AgentTreasuryStatus/>
 </section>;
}
