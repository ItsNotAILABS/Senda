import { createFileRoute } from "@tanstack/react-router";
import { WorldHome } from "@/components/world-home";

export const Route = createFileRoute("/world/")({
  component: WorldHome,
});
