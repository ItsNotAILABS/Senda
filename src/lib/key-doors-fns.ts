/** Which paid doors are actually on. The values of the keys never leave the server. */

import { createServerFn } from "@tanstack/react-start";

import { JUP_PUBLISHABLE, jupiterSecret } from "@/lib/jup-key";

export const keyDoors = createServerFn({ method: "GET" }).handler(async () => ({
  stripeSecret: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
  stripePublic: Boolean(process.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim() || process.env.STRIPE_PUBLISHABLE_KEY?.trim()),
  jupiter: Boolean(jupiterSecret()),
  jupiterPublic: Boolean(JUP_PUBLISHABLE),
}));
