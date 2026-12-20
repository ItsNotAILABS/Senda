/** Test seats. Ten wallets. The eleventh waits. This count lives in this server process. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const CAP = 10;
const seats = new Map<string, number>();

export const claimSeat = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet: z.string().min(32).max(64) }).parse(input))
  .handler(async ({ data }): Promise<{ ok: boolean; seats: number; cap: number; line: string }> => {
    const wallet = data.wallet.trim();
    if (!seats.has(wallet) && seats.size >= CAP) {
      return { ok: false, seats: seats.size, cap: CAP, line: `The test is full. ${CAP} wallets are in. This one is not.` };
    }
    seats.set(wallet, Date.now());
    return { ok: true, seats: seats.size, cap: CAP, line: `Seat ${seats.size} of ${CAP}. Not priced. This wallet only.` };
  });
