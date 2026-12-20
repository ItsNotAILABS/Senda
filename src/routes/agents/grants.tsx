import { createFileRoute } from "@tanstack/react-router";
import { GrantDesk } from "@/components/grant-desk";

export const Route = createFileRoute("/agents/grants")({
  component: GrantDesk,
});
