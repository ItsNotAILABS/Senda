import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { BearerView } from "@/components/bearer-view";

export const Route = createFileRoute("/c/$token")({
  component: Page,
  head: () => ({
    meta: [
      { title: "Senda bearer" },
      { name: "description", content: "A Senda bearer. The code is the claim. Senda does not keep it." },
    ],
  }),
});

function Page() {
  const { token } = Route.useParams();
  return (
    <AppShell>
      <BearerView seed={token} />
    </AppShell>
  );
}
