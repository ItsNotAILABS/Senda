/** @deprecated The live record is scoreAgent. This string is the share text. */

import { scoreAgent } from "@/lib/agent-rail/verify";

export function liveLines(input: {
  name: string;
  maxUsd: number;
  cap: number;
  wallet: string;
  book: string | null;
  settled?: { transaction: string; amount: string } | null;
  trade?: string | null;
}): string {
  return scoreAgent({
    name: input.name,
    maxUsd: input.maxUsd,
    cap: input.cap,
    wallet: input.wallet,
    book: input.book,
    trade: input.trade ?? null,
    settlement: input.settled ?? null,
  }).share;
}
