import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { LeaseRow } from "@/lib/mint-book/book";

export type LeaseHit = LeaseRow;

export const mintBookStatus = createServerFn({ method: "GET" }).handler(async () => (await import("@/lib/mint-book/book")).leaseStatus());

export const findLease = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ q: z.string().trim().min(1).max(64) }).parse(input))
  .handler(async ({ data }) => (await import("@/lib/mint-book/book")).searchLease(data.q, 12));
