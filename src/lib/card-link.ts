/** A Stripe Checkout page for a dollar amount. The card network takes the dollars. This does not move USDC. */

export async function cardLink(input: { usd: number; wallet?: string; method?: "credit" | "debit" | "apple" | "paypal" | "venmo" | "revolut" }): Promise<{ url: string; note: string }> {
  const res = await fetch("/api/fund-checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      usd: input.usd,
      method: input.method || "credit",
      receive: "USDC",
      wallet: input.wallet || "",
    }),
  });
  const json = (await res.json()) as { url?: string; note?: string; error?: string };
  if (!res.ok || !json.url) throw new Error(json.error || "The card page did not open.");
  return { url: json.url, note: json.note || "" };
}
