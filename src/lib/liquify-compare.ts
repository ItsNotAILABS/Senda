/** Liquify compare. Jupiter and Raydium, same input, ranked by raw output. A rank is not an order. */

import { quoteJup, USDC } from "@/lib/jup-exec";
import { raydiumSwap } from "@/lib/raydium";

export type LiquifyRoute = {
  venue: "jupiter" | "raydium";
  inAmount: string;
  outAmount: string;
  router: string;
  state: "indicative-quote";
};

export type LiquifyCompare = {
  schema: "senda.liquify.compare.v2";
  routes: LiquifyRoute[];
  rejected: string[];
  best: LiquifyRoute | null;
  executionEnabled: false;
  note: string;
};

const NOTE = "Quotes are indicative. A higher raw output is not a fill. The wallet still signs, and only the venue that signed is the one that moved.";

function more(a: string, b: string): boolean {
  try {
    return BigInt(a) > BigInt(b);
  } catch {
    return false;
  }
}

/** Same size on both books. Nothing here builds a transaction. */
export async function liquifyCompare(mint: string, usd: number, side: "buy" | "sell"): Promise<LiquifyCompare> {
  const amount = String(Math.max(1, Math.round(usd * 1e6)));
  const [jup, ray] = await Promise.all([
    quoteJup({ data: { mint, usd, side } }).catch(() => ({ error: "Jupiter did not answer." }) as { error: string }),
    raydiumSwap({
      data: side === "sell" ? { inputMint: mint, outputMint: USDC, amount: Number(amount) } : { inputMint: USDC, outputMint: mint, amount: Number(amount) },
    }).catch(() => ({ ok: false as const, reason: "Raydium did not answer." })),
  ]);
  const routes: LiquifyRoute[] = [];
  const rejected: string[] = [];
  if ("outAmount" in jup && jup.outAmount) {
    routes.push({
      venue: "jupiter",
      inAmount: amount,
      outAmount: jup.outAmount,
      router: jup.route.length ? jup.route.join(" → ") : "Jupiter",
      state: "indicative-quote",
    });
  } else {
    rejected.push(`jupiter: ${"error" in jup ? jup.error : "no quote"}`);
  }
  if (ray.ok && ray.outAmount) {
    routes.push({ venue: "raydium", inAmount: amount, outAmount: ray.outAmount, router: ray.venue, state: "indicative-quote" });
  } else {
    rejected.push(`raydium: ${ray.ok ? "no quote" : ray.reason}`);
  }
  routes.sort((a, b) => (more(a.outAmount, b.outAmount) ? -1 : more(b.outAmount, a.outAmount) ? 1 : a.venue < b.venue ? -1 : 1));
  return {
    schema: "senda.liquify.compare.v2",
    routes,
    rejected,
    best: routes[0] ?? null,
    executionEnabled: false,
    note: NOTE,
  };
}
