/** The bearer cut. Python decides the atoms. The Rust program is the same 10 bps on chain. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pyJson } from "@/lib/host-engine";

export const bearSplit = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ raw: z.number().int().positive() }).parse(input))
  .handler(async ({ data }) => {
    const body = (await pyJson("senda_bear", JSON.stringify({ raw: data.raw }))) as {
      ok?: boolean;
      ticket?: number;
      fee?: number;
      reason?: string;
    };
    if (!body.ok || !Number.isInteger(body.ticket) || !Number.isInteger(body.fee)) {
      throw new Error(body.reason === "empty" ? "Enter an amount." : "The bearer split was refused.");
    }
    return { ticket: body.ticket as number, fee: body.fee as number };
  });
