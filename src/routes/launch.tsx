import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { SoftwareStudio } from "@/components/software-studio";
import { VenturesDesk } from "@/components/ventures-desk";
import { LaunchDesk } from "@/components/launch-desk";

export const Route = createFileRoute("/launch")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <SoftwareStudio />
      <div id="venture-token-desk"><VenturesDesk /></div>
      <LaunchDesk />
    </AppShell>
  );
}
