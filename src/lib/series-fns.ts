/** Public series list. Ticket secrets are not a field. Remaining is read from balances, not saved. */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type SeriesRow = {
  name: string;
  parent: string;
  tickets: string[];
  cents: number;
  signature: string;
  at: number;
};

const FILE = "data/series.json";

async function load(): Promise<SeriesRow[]> {
  try {
    const raw = JSON.parse(await readFile(FILE, "utf8")) as SeriesRow[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export const saveSeries = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        name: z.string().trim().min(2).max(40),
        parent: z.string().min(32).max(64),
        tickets: z.array(z.string().min(32).max(64)).min(1).max(8),
        cents: z.number().int().positive(),
        signature: z.string().min(32).max(120),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const rows = await load();
    const next: SeriesRow = { ...data, at: Date.now() };
    await mkdir("data", { recursive: true });
    await writeFile(FILE, JSON.stringify([next, ...rows.filter((row) => row.signature !== data.signature)].slice(0, 40)));
    return { ok: true as const };
  });

export const listSeries = createServerFn({ method: "GET" }).handler(async () => load());
