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

/** Who owns this instrument. Python names it. The desk does not restate the rule. */
export const instrumentLine = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ kind: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const body = (await pyJson("senda_ticket", JSON.stringify({ kind: data.kind }))) as {
      ok?: boolean;
      line?: string;
      owner?: string;
      holds?: string;
      contract?: string;
      shield?: string;
    };
    if (!body.ok || typeof body.line !== "string" || !body.line) throw new Error("That instrument has no protocol.");
    return {
      line: body.line,
      owner: body.owner ?? "",
      holds: body.holds ?? "",
      contract: body.contract ?? "",
      shield: body.shield ?? "",
    };
  });
