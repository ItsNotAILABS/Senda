import { createFileRoute } from "@tanstack/react-router";
import { stripeClient } from "@/lib/money/stripe.server";

export const Route = createFileRoute("/api/checkout-status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const stripe = stripeClient();
        if (!stripe) return Response.json({ error: "Card charging is not open on the server." }, { status: 500 });
        const id = new URL(request.url).searchParams.get("id") || "";
        if (!/^cs_[A-Za-z0-9_]+$/.test(id) || id.length > 120) {
          return Response.json({ error: "That is not a checkout session." }, { status: 400 });
        }
        try {
          const session = await stripe.checkout.sessions.retrieve(id);
          return Response.json({
            id: session.id,
            paid: session.payment_status === "paid",
            status: session.status,
            amount: session.amount_total,
            currency: session.currency,
            desk: session.metadata?.desk || "",
            wallet: session.metadata?.wallet || "",
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Stripe did not return the session.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
