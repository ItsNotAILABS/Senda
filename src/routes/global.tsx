import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { InternationalDesk } from "@/components/international-desk";

export const Route = createFileRoute("/global")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <InternationalDesk />
    </AppShell>
  );
}
