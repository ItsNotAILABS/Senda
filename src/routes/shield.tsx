import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { SendaShield } from "@/components/senda-shield";

export const Route = createFileRoute("/shield")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <SendaShield />
    </AppShell>
  );
}
