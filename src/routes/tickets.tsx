import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { TicketDesk } from "@/components/ticket-desk";

export const Route = createFileRoute("/tickets")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <TicketDesk />
    </AppShell>
  );
}
