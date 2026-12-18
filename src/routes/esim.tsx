import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { EsimDesk } from "@/components/esim-desk";

export const Route = createFileRoute("/esim")({
  component: EsimPage,
});

function EsimPage() {
  return (
    <AppShell>
      <EsimDesk />
    </AppShell>
  );
}
