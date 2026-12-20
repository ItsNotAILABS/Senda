/** The phone calls these. The account math stays on the server. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";

const sig = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/);

export type GrokReceipt = {
  id: string;
  rail: string;
  payer: string;
  destination: string;
  receivedCents: number;
};

export const quoteSol = createServerFn({ method: "GET" }).handler(async () => {
  const { quoteSolPrice } = await import("./grok-access.server");
  return quoteSolPrice();
});

export const readAccess = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { readGrok } = await import("./grok-access.server");
    return readGrok(context.userId);
  });

export const grantUsdc = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ signature: sig, wallet: z.string().min(32).max(48) }).parse(input))
  .handler(async ({ data, context }) => {
    const { grantUsdcPaid } = await import("./grok-access.server");
    return grantUsdcPaid(context.userId, data.signature, data.wallet);
  });

export const grantSol = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ signature: sig, wallet: z.string().min(32).max(48), usd: z.number().min(1).max(500) }).parse(input))
  .handler(async ({ data, context }) => {
    const { grantSolPaid } = await import("./grok-access.server");
    return grantSolPaid(context.userId, data.signature, data.wallet, data.usd);
  });

export const grantCard = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => z.object({ session: z.string().regex(/^cs_[A-Za-z0-9_]+$/).max(120) }).parse(input))
  .handler(async ({ data, context }) => {
    const { grantCardPaid } = await import("./grok-access.server");
    return grantCardPaid(context.userId, data.session);
  });
