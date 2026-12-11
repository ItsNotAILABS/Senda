import { createFileRoute } from "@tanstack/react-router";
import { SendapayOut } from "@/components/sendapay-out";

export const Route = createFileRoute("/payments/payouts")({
  component: Page,
});

function Page() {
  return <SendapayOut />;
}
