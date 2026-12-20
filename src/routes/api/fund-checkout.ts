import { createFileRoute } from "@tanstack/react-router";
import type Stripe from "stripe";
import { stripeClient } from "@/lib/money/stripe.server";

/** Card-network checkout for a dollar amount. Separate from the Studio placeholder session. */
const METHODS = ["apple", "debit", "credit", "venmo", "paypal", "revolut"] as const;
type Method = (typeof METHODS)[number];

const MIN_CENTS: Record<Method, number> = {
  apple: 50,
  debit: 50,
  credit: 50,
  venmo: 100,
  paypal: 100,
  revolut: 100,
};

const LABEL: Record<Method, string> = {
  apple: "Apple Pay",
  debit: "Debit card",
  credit: "Credit card",
  venmo: "Venmo",
  paypal: "PayPal",
  revolut: "Revolut Pay",
};

function isMethod(v: string): v is Method {
  return (METHODS as readonly string[]).includes(v);
}

export const Route = createFileRoute("/api/fund-checkout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const stripe = stripeClient();
        if (!stripe) {
          return Response.json(
            { error: "Card charging is not open on the server. Crypto and Robinhood do not use it." },
            { status: 500 },
          );
        }
        let body: { usd?: unknown; method?: unknown; receive?: unknown; wallet?: unknown };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ error: "Send an amount and a method." }, { status: 400 });
        }
        const method = typeof body.method === "string" ? body.method : "";
        if (!isMethod(method)) return Response.json({ error: "That method is not on this rail." }, { status: 400 });
        const usd = typeof body.usd === "number" ? body.usd : Number(body.usd);
        const cents = Math.round(usd * 100);
        if (!Number.isFinite(cents) || cents < MIN_CENTS[method]) {
          return Response.json(
            { error: `Minimum for ${LABEL[method]} is $${(MIN_CENTS[method] / 100).toFixed(2)}.`, minimum: MIN_CENTS[method] / 100 },
            { status: 400 },
          );
        }
        if (cents > 1_000_000) return Response.json({ error: "Maximum on this rail is $10,000." }, { status: 400 });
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
        const receive = body.receive === "SOL" ? "SOL" : "USDC";
        const wallet = typeof body.wallet === "string" ? body.wallet.slice(0, 80) : "";
        const base = {
          mode: "payment" as const,
          success_url: `${origin}/wallets?deposit=paid&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/wallets?deposit=cancel`,
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "usd",
                unit_amount: cents,
                product_data: {
                  name: `Senda · ${LABEL[method]}`,
                  description: "Stripe collects this payment. It does not send USDC or SOL to a wallet.",
                },
              },
            },
          ],
          metadata: {
            desk: "fund",
            method,
            receive,
            wallet,
            settles: "stripe",
          },
          billing_address_collection: "auto",
          phone_number_collection: { enabled: false },
          automatic_tax: { enabled: false },
          allow_promotion_codes: false,
        };
        const card = ["card"] as Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[];
        const paypal = ["paypal"] as Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[];
        const revolut = ["revolut_pay"] as Stripe.Checkout.SessionCreateParams.AllowedPaymentMethodType[];
        const primary = method === "paypal" || method === "venmo" ? paypal : method === "revolut" ? revolut : card;
        const cardRail = primary === card;
        const paypalRail = primary === paypal;
        let note = "";
        if (method === "venmo") {
          note = "Venmo is not its own Stripe method. This opens PayPal Checkout, which is the live rail.";
        }
        if (method === "apple") {
          note = "Apple Pay shows on the card page when this phone has a card in the wallet.";
        }
        if (method === "debit" || method === "credit") {
          note = "Debit and credit both open the card page. The network decides the card.";
        }
        if (method === "paypal") note = "PayPal opens on Stripe. The address is asked only if PayPal needs it.";
        if (method === "revolut") note = "Revolut Pay opens on Stripe. No phone and no promo code.";
        const payRef = `S${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
        try {
          const session = await stripe.checkout.sessions.create({
            ...base,
            allowed_payment_method_types: primary,
            ...(cardRail
              ? {
                  wallet_options: { link: { display: "auto" as const } },
                  payment_method_options: { card: { request_three_d_secure: "automatic" as const } },
                  payment_intent_data: { statement_descriptor_suffix: "SENDA" },
                }
              : paypalRail
                ? {
                    payment_method_options: { paypal: { reference: payRef } },
                    payment_intent_data: { statement_descriptor: "SENDA" },
                  }
                : {
                    payment_intent_data: { statement_descriptor: "SENDA" },
                  }),
          });
          if (!session.url) return Response.json({ error: "Stripe did not return a checkout page." }, { status: 502 });
          return Response.json({ url: session.url, note });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Stripe refused the session.";
          return Response.json({ error: message }, { status: 400 });
        }
      },
    },
  },
});
