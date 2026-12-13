import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { NotesDesk } from "@/components/notes-desk";

export const Route = createFileRoute("/notes")({
  component: NotesPage,
});

function NotesPage() {
  return (
    <AppShell>
      <div className="px-3 py-3 lg:px-4">
        <NotesDesk />
      </div>
    </AppShell>
  );
}
