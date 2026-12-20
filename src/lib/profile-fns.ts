import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";

const Body = z.object({
  name: z.string().trim().min(1).max(40),
  ms: z.number().min(0).max(120_000),
  ok: z.boolean(),
  symbol: z.string().trim().max(16).optional(),
});

function pick(times: number[], p: number): number {
  if (!times.length) return 0;
  const i = Math.min(times.length - 1, Math.max(0, Math.round((times.length - 1) * p)));
  return times[i];
}

/** The same span the Go profiler keeps. The phone writes it here so a publish still has the number. */
export const noteSpan = createServerFn({ method: "POST" })
  .validator((input: unknown) => Body.parse(input))
  .handler(async ({ data }) => {
    const symbol = data.symbol || "";
    const ms = Math.round(data.ms);
    const sql = await getSql();
    await sql`
      insert into profile_span (id, name, ms, ok, symbol)
      values (${crypto.randomUUID()}, ${data.name}, ${ms}, ${data.ok}, ${symbol})
    `;
    void fetch("http://127.0.0.1:8091/span", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: data.name, ms, ok: data.ok, symbol }),
      signal: AbortSignal.timeout(400),
    }).catch(() => undefined);
    const rows = await sql<{ ms: number }>`select ms from profile_span where name = ${data.name} order by created_at desc limit 40`;
    const times = rows.map((row) => Number(row.ms)).filter((n) => n >= 0).sort((a, b) => a - b);
    return { n: times.length, p50: pick(times, 0.5), p95: pick(times, 0.95) };
  });
