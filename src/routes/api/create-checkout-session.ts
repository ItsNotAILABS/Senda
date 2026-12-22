import { createFileRoute } from "@tanstack/react-router";
import { stripeClient } from "@/lib/money/stripe.server";

export const Route = createFileRoute("/api/create-checkout-session")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const stripe = stripeClient();
        if (!stripe) {
          return Response.json(
            { error: "Card charging is not open on the server. USDC does not use Stripe." },
            { status: 500 },
          );
        }
        let body: { usd?: unknown; name?: unknown; wallet?: unknown; desk?: unknown };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Send an amount." }, { status: 400 });
        }
        const usd = typeof body.usd === "number" ? body.usd : Number(body.usd);
        const cents = Math.round(usd * 100);
        if (!Number.isFinite(cents) || cents < 50 || cents > 1_000_000) {
          return Response.json({ error: "A card buy is $0.50 to $10,000." }, { status: 400 });
        }
        const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 80) : "";
        if (name.length < 2) return Response.json({ error: "Name what this payment is for." }, { status: 400 });
        const wallet = typeof body.wallet === "string" ? body.wallet.trim().slice(0, 80) : "";
        const originHeader = request.headers.get("origin");
        let origin = "";
        if (originHeader) {
          try {
            const u = new URL(originHeader);
            if (u.protocol === "https:" || u.protocol === "http:") origin = u.origin;
          } catch {
            origin = "";
          }
        }
        if (!origin) return Response.json({ error: "Missing origin." }, { status: 400 });
        const desk = body.desk === "model" ? "model" : "card";
        try {
          const session = await stripe.checkout.sessions.create({
            ui_mode: "form",
            mode: "payment",
            billing_address_collection: "auto",
            phone_number_collection: { enabled: false },
            automatic_tax: { enabled: false },
            allow_promotion_codes: false,
            submit_type: "pay",
            wallet_options: { link: { display: "auto" } },
            payment_method_options: { card: { request_three_d_secure: "automatic" } },
            payment_intent_data: { statement_descriptor_suffix: "SENDA" },
            return_url: desk === "model" ? `${origin}/agents?credit={CHECKOUT_SESSION_ID}` : `${origin}/cards?session_id={CHECKOUT_SESSION_ID}`,
            line_items: [
              {
                quantity: 1,
                price_data: {
                  currency: "usd",
                  unit_amount: cents,
                  product_data: {
                    name: desk === "model" ? "Desk model credit" : name,
                    description: desk === "model" ? "A card payment to Senda. It is not a USDC transfer." : "Stripe charges the card. This payment does not send USDC.",
                  },
                },
              },
            ],
            metadata: { desk, wallet, name: desk === "model" ? "Desk model credit" : name },
          });
          if (!session.client_secret || !session.id) {
            return Response.json({ error: "Stripe did not return a form secret." }, { status: 502 });
          }
          return Response.json({ client_secret: session.client_secret, id: session.id });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Stripe refused the session.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
