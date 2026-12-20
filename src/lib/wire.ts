/** The same wire as the home. Not a second, shorter feed. */

import { createServerFn } from "@tanstack/react-start";
import { pullHeadlines } from "@/lib/headlines";

export type Headline = { title: string; link: string; source: string; blurb: string };

export const loadHeadlines = createServerFn({ method: "GET" }).handler(async (): Promise<Headline[]> => {
  const rows = await pullHeadlines();
  return rows.map((row) => ({
    title: row.title,
    link: row.url,
    source: row.source,
    blurb: row.copy || row.blurb,
  }));
});
