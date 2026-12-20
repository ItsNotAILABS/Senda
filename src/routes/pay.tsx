import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { PayDesk } from "@/components/pay-desk";

export const Route = createFileRoute("/pay")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <PayDesk />
    </AppShell>
  );
}
