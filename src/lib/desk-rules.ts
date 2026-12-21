/** The desk asks. Python answers. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { dcaOnStack, riskOnStack } from "@/lib/stack-rule.server";

export const priceDca = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      usd: z.number().positive(),
      rounds: z.number().int(),
      everyDays: z.number().int(),
      strategy: z.enum(["time", "band"]),
      minUsd: z.number().nullable().optional(),
      maxUsd: z.number().nullable().optional(),
    }).parse(input),
  )
  .handler(async ({ data }) => dcaOnStack(data));

export const gateRisk = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      side: z.enum(["buy", "sell"]),
      usd: z.number(),
      cap: z.number(),
      series: z.array(z.number()).max(64),
    }).parse(input),
  )
  .handler(async ({ data }) => riskOnStack(data));
