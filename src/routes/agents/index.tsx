import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { AgentFloor } from "@/components/agent-floor";
import { grantCard } from "@/lib/grok-meter";
import { getHouse, HOUSE_FALLBACK } from "@/lib/sol-house";

export const Route = createFileRoute("/agents/")({
  loader: () => getHouse().catch(() => HOUSE_FALLBACK),
  component: Page,
});

function Page() {
  const names = Route.useLoaderData();
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("credit");
    if (!id || id === "cancel") {
      if (id === "cancel") toast.message("The card was not charged.");
      return;
    }
    let live = true;
    void fetch(`/api/checkout-status?id=${encodeURIComponent(id)}`)
      .then((res) => res.json() as Promise<{ paid?: boolean; amount?: number; desk?: string; wallet?: string; error?: string }>)
      .then((row) => {
        if (!live) return;
        const usd = Math.round(Number(row.amount || 0)) / 100;
        if (!row.paid || row.desk !== "model" || !(usd > 0)) {
          toast.error(row.error || "Stripe has not marked that payment paid.");
          return;
        }
        void grantCard({ data: { session: id } }).then((saved) => {
          toast.success(saved.applied ? `Stripe paid Senda $${usd.toFixed(2)}. Grok is open on this account.` : "That card is already on the account.");
        }).catch((error) => {
          toast.error(error instanceof Error ? error.message : "The card did not land on the account.");
        });
        const url = new URL(window.location.href);
        url.searchParams.delete("credit");
        window.history.replaceState({}, "", url.pathname + url.search);
      })
      .catch(() => {
        if (live) toast.error("Stripe did not confirm the card.");
      });
    return () => {
      live = false;
    };
  }, []);
  return <AgentFloor names={names} />;
}
