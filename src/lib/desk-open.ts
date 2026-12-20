import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { openUser } from "@/lib/desk-user";

/** Opens this wallet's row. A second wallet is a second row. Nothing here is a key. */
export const openDeskUser = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet: z.string(), lang: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const opened = openUser(data.wallet, data.lang);
    if (!opened.ok) return opened;
    try {
      const { getSql } = await import("@/lib/db");
      const db = await getSql();
      const rows = await db<{ wallet: string; lang: string }>`
        insert into desk_user (wallet, lang)
        values (${opened.user.wallet}, ${opened.user.lang})
        on conflict (wallet) do update set lang = desk_user.lang
        returning wallet, lang
      `;
      const row = rows[0];
      if (row && (row.lang === "en" || row.lang === "es")) {
        return { ok: true as const, user: { wallet: row.wallet, lang: row.lang } };
      }
    } catch {
      /* the desk still opens. the row is written when the database is up. */
    }
    return opened;
  });
