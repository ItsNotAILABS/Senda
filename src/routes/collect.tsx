import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { SlabDesk } from "@/components/slab-desk";

export const Route = createFileRoute("/collect")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <SlabDesk />
    </AppShell>
  );
}
