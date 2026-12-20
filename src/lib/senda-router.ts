/** Senda's router.
 * Every size asks the same venues: the Jupiter quote, Jupiter's meta-aggregator (Metis, JupiterZ, DFlow, OKX), Ultra when it is gasless, Raydium, DFlow, deBridge on Solana, and a launch curve or pool when the coin has one.
 * The size does not drop a venue. It is only the band on the fill. The venue that returns the most tokens signs.
 * A venue may build the swap instructions. It does not set the priority.
 * Jupiter is asked for a skeleton with priority 0. Senda overwrites the compute budget before the wallet opens.
 * Ultra is the exception: its gasless execute must keep the original transaction, so that lane adds no Senda priority.
 * The meta-aggregator lane is also unsigned by Senda. Jupiter lands that one.
 */

export function routeBand(usd: number): "tape" | "book" | "block" {
  if (!(usd > 0) || usd < 50) return "tape";
  if (usd < 2000) return "book";
  return "block";
}

export function venueSwapBody(quote: unknown, userPublicKey: string) {
  return {
    quoteResponse: quote,
    userPublicKey,
    dynamicComputeUnitLimit: true,
    dynamicSlippage: false,
    // 0 means "do not choose a priority". If a venue rejects 0, the caller retries and still overwrites the fee.
    prioritizationFeeLamports: 0,
  };
}

export function routerToast(venue: string, built: number): string {
  const gasless = /ultra/i.test(venue);
  const fee = gasless
    ? "That lane is gasless, so Senda does not add a priority fee."
    : "Senda writes the priority. The venue does not.";
  if (built <= 1) return `Senda router · ${venue} was the only route that built. ${fee}`;
  return `Senda router · ${venue} returned the most tokens of ${built}. ${fee}`;
}

export function routerRoute(venue: string, others: string[]): string {
  return others.length ? `Senda · ${venue} beat ${others.join(", ")}` : `Senda · ${venue}`;
}
