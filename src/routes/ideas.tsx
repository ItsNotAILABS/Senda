import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { IdeaDesk } from "@/components/idea-desk";

export const Route = createFileRoute("/ideas")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <IdeaDesk />
    </AppShell>
  );
}
