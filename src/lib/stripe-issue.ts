/** Stripe Issuing. A virtual card exists only if this Stripe account has Issuing turned on. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

function secret(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() || "";
}

async function stripeForm(path: string, fields: Record<string, string>) {
  const key = secret();
  if (!key) return { ok: false as const, error: "STRIPE_SECRET_KEY is not set. Nothing was issued." };
  const body = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) if (value) body.set(name, value);
  const res = await fetch(`https://api.stripe.com${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string }; id?: string; last4?: string; brand?: string; exp_month?: number; exp_year?: number; status?: string };
  if (!res.ok) return { ok: false as const, error: json.error?.message || `Stripe ${res.status}` };
  return { ok: true as const, body: json };
}

const issueInput = z.object({
  first: z.string().min(1).max(40),
  last: z.string().min(1).max(40),
  email: z.string().email().max(80),
  line1: z.string().min(3).max(80),
  city: z.string().min(2).max(40),
  state: z.string().min(2).max(20),
  postal: z.string().min(3).max(12),
  country: z.string().length(2),
  dailyUsd: z.number().min(1).max(10000),
});

export const issueStripeCard = createServerFn({ method: "POST" })
  .validator((input: unknown) => issueInput.parse(input))
  .handler(async ({ data }) => {
    const holder = await stripeForm("/v1/issuing/cardholders", {
      name: `${data.first} ${data.last}`,
      email: data.email,
      type: "individual",
      "individual[first_name]": data.first,
      "individual[last_name]": data.last,
      "billing[address][line1]": data.line1,
      "billing[address][city]": data.city,
      "billing[address][state]": data.state,
      "billing[address][postal_code]": data.postal,
      "billing[address][country]": data.country.toUpperCase(),
    });
    if (!holder.ok) return { ok: false as const, error: holder.error };
    const cardholder = holder.body.id || "";
    if (!cardholder) return { ok: false as const, error: "Stripe did not return a cardholder." };
    const cents = String(Math.round(data.dailyUsd * 100));
    const card = await stripeForm("/v1/issuing/cards", {
      cardholder,
      currency: "usd",
      type: "virtual",
      status: "active",
      "spending_controls[spending_limits][0][amount]": cents,
      "spending_controls[spending_limits][0][interval]": "daily",
    });
    if (!card.ok) return { ok: false as const, error: card.error };
    return {
      ok: true as const,
      id: card.body.id || "",
      last4: card.body.last4 || "",
      brand: card.body.brand || "",
      exp: card.body.exp_month && card.body.exp_year ? `${card.body.exp_month}/${card.body.exp_year}` : "",
      status: card.body.status || "active",
    };
  });
