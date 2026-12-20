/** One plug. Every card door reads the secret here. USDC never does. */

import Stripe from "stripe";

export const STRIPE_API_VERSION = "2026-09-30.endive" as const;

export function stripeSecret(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() || "";
}

let cached: Stripe | null = null;
let cachedKey = "";

export function stripeClient(): Stripe | null {
  const key = stripeSecret();
  if (!key) return null;
  if (cached && cachedKey === key) return cached;
  cachedKey = key;
  cached = new Stripe(key, {
    apiVersion: STRIPE_API_VERSION,
    timeout: 20_000,
    maxNetworkRetries: 1,
  });
  return cached;
}