/** The buy venues. A desk and an agent read this. Neither may name one venue as the buy. */

export const ROUTE_VENUES = ["Jupiter", "Jupiter Ultra", "Meta-aggregator", "Raydium", "DFlow"] as const;

export function routeLaw() {
  return {
    signs: false as const,
    only: null,
    venues: [...ROUTE_VENUES],
    line: "The buy asks Jupiter, Ultra, the meta-aggregator, Raydium, and DFlow. Phantom signs the best.",
  };
}

/** A caller that tries to pin the buy to one name is refused. Nothing is signed. */
export function refuseOnlyVenue(only: unknown): void {
  if (only != null && String(only).trim() !== "") {
    throw new Error("A buy is not one venue. The route law refuses a single name.");
  }
}
