import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { CryptoTv } from "@/components/crypto-tv";

export const Route = createFileRoute("/market")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <CryptoTv />
    </AppShell>
  );
}
