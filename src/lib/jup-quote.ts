import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { jupQuote } from "@/lib/jup-cli";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";

/** What the fixed USDC price is in SOL, from the Jupiter CLI. It does not sign. */
export const quoteStore = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ usd: z.number() }).parse(input))
  .handler(async ({ data }) => {
    const usd = Math.round(data.usd * 100) / 100;
    if (!(usd >= 0.5) || usd > 5000) throw new Error("That price is not one this store can quote.");
    const raw = String(Math.round(usd * 1_000_000));
    return jupQuote({ inputMint: USDC, outputMint: SOL, amount: raw });
  });
