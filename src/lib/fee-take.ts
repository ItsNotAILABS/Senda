/** The desk cut, in USDC, in the same transfer the sends already use. No second fee on top of this one. */

import { cutUsd, recordTake, usdcFeeAccount } from "@/lib/desk-fee";
import { payToken } from "@/lib/solana-pay";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export async function takeCut(input: { owner: string; usd: number; bps: number; lane: string }): Promise<{ signature: string; usd: number }> {
  const usd = cutUsd(input.usd, input.bps);
  if (!(usd >= 0.000001)) throw new Error("That size does not cover the fee.");
  const paid = await payToken({
    owner: input.owner,
    to: usdcFeeAccount(),
    mint: USDC,
    symbol: "USDC",
    amount: usd,
    decimals: 6,
    quiet: true,
  });
  recordTake({ at: Date.now(), lane: input.lane, bps: input.bps, usd, signature: paid.signature });
  return { signature: paid.signature, usd };
}
