import { createFileRoute } from "@tanstack/react-router";
import { ChangelogDesk } from "@/components/changelog-desk";

export const Route = createFileRoute("/docs/changelog")({
  component: Page,
});

function Page() {
  return <ChangelogDesk />;
}
