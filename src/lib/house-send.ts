import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Devnet Coffer deploy key. It signs house sends. Customer USDC does not land here. */
export const HOUSE = "FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA";
export const AGENT = "5MCbNsLHuGR1aghnEwWNLDnbRMVvQg1ThekF6mDNKtXs";

export const houseUsdc = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ to: z.string().min(32).max(48), usd: z.number() }).parse(input))
  .handler(async ({ data }) => {
    const { cliHouseUsdc, cliUsdcBalance } = await import("@/lib/solana-cli");
    const before = await cliUsdcBalance(HOUSE);
    const sent = await cliHouseUsdc(data.to, data.usd);
    return { ...sent, before };
  });
