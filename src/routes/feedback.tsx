import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { FeedbackDesk } from "@/components/feedback-desk";

export const Route = createFileRoute("/feedback")({
  component: FeedbackPage,
});

function FeedbackPage() {
  return (
    <AppShell>
      <div className="px-3 py-3 lg:px-4">
        <FeedbackDesk />
      </div>
    </AppShell>
  );
}
