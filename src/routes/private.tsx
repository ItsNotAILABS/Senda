import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { BearerView } from "@/components/bearer-view";
import { SendaPrivate } from "@/components/senda-private";
import { readBearer } from "@/lib/bear-link";

export const Route = createFileRoute("/private")({
  component: Page,
});

function Page() {
  const [hold, setHold] = useState(false);
  useEffect(() => {
    const sync = () => {
      try {
        setHold(Boolean(readBearer(window.location.hash)));
      } catch {
        setHold(false);
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return <AppShell>{hold ? <BearerView /> : <SendaPrivate />}</AppShell>;
}
