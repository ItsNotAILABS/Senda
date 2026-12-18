/** The profile that belongs to the login, not to one phone. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { admitProfile } from "@/lib/account-gate";

const Body = z.object({
  name: z.string().max(40).optional(),
  badge: z.string().max(400_000),
  stickers: z.array(z.string().max(120)).max(6),
});

export const saveProfile = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => Body.parse(input))
  .handler(async ({ data, context }) => {
    let row: { name: string; badge: string; stickers: string[] };
    try {
      const admitted = await admitProfile({ name: data.name || "", badge: data.badge, stickers: data.stickers });
      if (!admitted.ok) return admitted;
      row = admitted;
    } catch {
      return { ok: false as const, error: "The account book is not on this host." };
    }
    const { getSql } = await import("@/lib/db");
    const db = await getSql();
    await db`
      insert into account_profile (user_id, display_name, badge, stickers)
      values (${context.userId}, ${row.name}, ${row.badge}, ${JSON.stringify(row.stickers)})
      on conflict (user_id) do update set
        display_name = excluded.display_name,
        badge = excluded.badge,
        stickers = excluded.stickers,
        updated_at = now()
    `;
    return { ok: true as const };
  });

export const loadProfile = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSql } = await import("@/lib/db");
    const db = await getSql();
    const rows = await db<{ display_name: string; badge: string; stickers: string }>`
      select display_name, badge, stickers from account_profile where user_id = ${context.userId}
    `;
    const hit = rows[0];
    let stickers: string[] = [];
    try {
      const parsed = JSON.parse(hit?.stickers || "[]") as unknown;
      stickers = Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
    } catch {
      stickers = [];
    }
    return { name: hit?.display_name || "", badge: hit?.badge || "", stickers };
  });
