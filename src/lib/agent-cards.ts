/** Cards an agent can pull and post. A card is a picture. It is not a signature. */

import { createServerFn } from "@tanstack/react-start";

export type AgentCard = {
  id: string;
  kind: "live" | "pool" | "post";
  title: string;
  sub: string;
  value: string;
  change: number | null;
  points: number[];
  starred: boolean;
  signs: boolean;
  sign: string;
  by: string;
};

export function fraction(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  const v = Math.abs(n) > 1.5 ? n / 100 : n;
  if (Math.abs(v) > 5) return null;
  return v;
}

/** The tape prints a percent. The card paints a fraction. */
export function percent(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  const v = n / 100;
  if (Math.abs(v) > 5) return null;
  return v;
}

export function usd(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `$${(n / 1_000).toFixed(1)}k`;
  if (n >= 1) return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (n > 0) return `$${n.toPrecision(3)}`;
  return "$0.00";
}

function cut(raw: unknown, max: number): string {
  return typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function pointsOf(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n))
    .slice(-24);
}

export function liveCards(
  rows: { symbol: string; price: number; change: number }[],
  stars: ReadonlySet<string>,
): AgentCard[] {
  return rows
    .filter((row) => row.symbol && row.price > 0)
    .slice(0, 8)
    .map((row) => {
      const id = `live:${row.symbol.toUpperCase()}`;
      return {
        id,
        kind: "live" as const,
        title: row.symbol.toUpperCase(),
        sub: "Live tape",
        value: usd(row.price),
        change: percent(row.change),
        points: [],
        starred: stars.has(id),
        signs: false,
        sign: "A read. Nothing here is signed.",
        by: "",
      };
    });
}

export type PoolRow = {
  id?: string;
  dex?: string;
  type?: string;
  liquidity?: number;
  volume?: number;
  quote?: string;
};

export function poolCards(
  input: { mint: string; symbol?: string; pools?: PoolRow[]; dayChange?: number },
  stars: ReadonlySet<string>,
): AgentCard[] {
  const symbol = (input.symbol || "").toUpperCase();
  const day = fraction(Number(input.dayChange));
  return (input.pools || [])
    .filter((row) => row.id)
    .slice(0, 8)
    .map((row, i) => {
      const id = `pool:${row.id}`;
      const name = symbol || (row.dex || "Pool");
      return {
        id,
        kind: "pool" as const,
        title: name,
        sub: [row.dex, row.type, row.quote].filter(Boolean).join(" · ") || "Pool",
        value: usd(Number(row.liquidity) || 0),
        change: i === 0 ? day : null,
        points: [],
        starred: stars.has(id),
        signs: true,
        sign: "A swap of this pool still needs your signature. This card is not a transaction.",
        by: "",
      };
    });
}

export function postedCard(input: Record<string, unknown>, stars: ReadonlySet<string>): { ok: true; card: AgentCard } | { ok: false; line: string } {
  const title = cut(input.title, 42);
  const value = cut(input.value, 24);
  if (!title || !value) return { ok: false, line: "A post needs a title and a value. It is a card, not a paragraph." };
  const id = `post:${crypto.randomUUID()}`;
  return {
    ok: true,
    card: {
      id,
      kind: "post",
      title,
      sub: cut(input.sub, 80) || "Posted",
      value,
      change: fraction(Number(input.change)),
      points: pointsOf(input.points),
      starred: stars.has(id),
      signs: false,
      sign: "A post. It does not sign and it is not a live quote.",
      by: cut(input.by || input.model, 32),
    },
  };
}

export const listTray = createServerFn({ method: "GET" }).handler(async () => {
  const { trayPayload } = await import("@/lib/agent-cards.server");
  return trayPayload();
});

export const listPools = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const mint = input && typeof input === "object" && "mint" in input ? String((input as { mint?: unknown }).mint || "") : "";
    return { mint: mint.trim().slice(0, 64) };
  })
  .handler(async ({ data }) => {
    const { poolPayload } = await import("@/lib/agent-cards.server");
    return poolPayload(data.mint);
  });

export const flipStar = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const id = input && typeof input === "object" && "id" in input ? String((input as { id?: unknown }).id || "") : "";
    return { id: id.trim().slice(0, 120) };
  })
  .handler(async ({ data }) => {
    const { starPayload } = await import("@/lib/agent-cards.server");
    return starPayload(data.id);
  });

