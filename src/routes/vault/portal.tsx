import { createFileRoute } from "@tanstack/react-router";
import { PortalDesk } from "@/components/portal-desk";

export const Route = createFileRoute("/vault/portal")({
  component: Page,
});

function Page() {
  return <PortalDesk />;
}
