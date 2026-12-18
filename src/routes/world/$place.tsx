import { createFileRoute } from "@tanstack/react-router";
import { WorldPlace } from "@/components/world-home";

export const Route = createFileRoute("/world/$place")({
  component: Page,
});

function Page() {
  const { place } = Route.useParams();
  return <WorldPlace place={place} />;
}
