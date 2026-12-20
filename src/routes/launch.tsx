import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { LaunchDesk } from "@/components/launch-desk";
import { SendaTokenomicsPanel } from "@/components/senda-tokenomics-panel";

export const Route = createFileRoute("/launch")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <SendaTokenomicsPanel />
      <LaunchDesk />
    </AppShell>
  );
}
