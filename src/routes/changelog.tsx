import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { ChangelogDesk } from "@/components/changelog-desk";

export const Route = createFileRoute("/changelog")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <ChangelogDesk />
    </AppShell>
  );
}
