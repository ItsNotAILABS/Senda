import { createFileRoute } from "@tanstack/react-router";
import { BearerView } from "@/components/bearer-view";

export const Route = createFileRoute("/bear")({
  component: BearerView,
});
