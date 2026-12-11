import { createFileRoute } from "@tanstack/react-router";
import { StoreFront } from "@/components/store-front";

export const Route = createFileRoute("/work/s/$id")({
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  return <StoreFront id={id} />;
}
