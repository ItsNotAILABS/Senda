import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { PayslipDesk } from "@/components/payslip-desk";

export const Route = createFileRoute("/payments/slip")({
  component: Page,
});

function Page() {
  return (
    <AppShell>
      <PayslipDesk />
    </AppShell>
  );
}
