import { createFileRoute } from "@tanstack/react-router";
import { NetworkDesk } from "@/components/network-desk";

export const Route = createFileRoute("/payments/network")({
  component: Page,
});

function Page() {
  return <NetworkDesk />;
}
