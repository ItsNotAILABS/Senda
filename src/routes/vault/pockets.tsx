import { createFileRoute } from "@tanstack/react-router";
import { PocketsDesk } from "@/components/pockets-desk";

export const Route = createFileRoute("/vault/pockets")({
  component: Page,
});

function Page() {
  return <PocketsDesk />;
}
