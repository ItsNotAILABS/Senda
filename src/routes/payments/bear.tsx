import { createFileRoute } from "@tanstack/react-router";
import { SendaPrivate } from "@/components/senda-private";

export const Route = createFileRoute("/payments/bear")({
  component: SendaPrivate,
});
