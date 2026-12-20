import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { WorldHome } from "@/components/world-home";

export const Route = createFileRoute("/global")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <WorldHome />
    </AppShell>
  );
}
