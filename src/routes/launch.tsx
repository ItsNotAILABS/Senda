import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { SendaTokenomicsPanel } from "@/components/senda-tokenomics-panel";
import { LaunchDesk } from "@/components/launch-desk";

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
