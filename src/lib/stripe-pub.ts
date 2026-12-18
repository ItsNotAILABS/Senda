/** Stripe publishable key. It mounts Stripe.js. It does not charge a card. */

export const STRIPE_PUBLISHABLE =
  "pk_live_51Ug8cM53Xa35qgbqY57q2d9VXeTTdqPOYkfLhAVjC5J2nfhTFGtTktcHs2UNRTsPqM4Sc7Bce6Bv9T6s4ceUaeWh00XQt4DfUO";

export function stripePublishable(): string {
  const fromEnv = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
  return (typeof fromEnv === "string" && fromEnv.startsWith("pk_") ? fromEnv : "") || STRIPE_PUBLISHABLE;
}
