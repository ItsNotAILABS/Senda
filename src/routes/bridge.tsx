import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { BridgeDesk } from "@/components/bridge-desk";

export const Route = createFileRoute("/bridge")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <BridgeDesk />
    </AppShell>
  );
}
