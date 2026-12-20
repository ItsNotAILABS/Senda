/** The account that follows the wallet. A name is written only after that wallet signs. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { pyJson } from "@/lib/host-engine";

const wallet = z.string().min(32).max(48);

async function sql() {
  const { getSql } = await import("@/lib/db");
  return getSql();
}

export const loadWalletAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ wallet }).parse(input))
  .handler(async ({ data }) => {
    const db = await sql();
    const rows = await db<{ display_name: string; lang: string }>`
      select display_name, lang from wallet_account where wallet = ${data.wallet}
    `;
    return { wallet: data.wallet, displayName: rows[0]?.display_name || "", lang: rows[0]?.lang || "en" };
  });

export const saveWalletAccount = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      wallet,
      nonce: z.string().regex(/^[a-f0-9]{32}$/),
      name: z.string().max(40),
      lang: z.enum(["en", "es"]).optional(),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const db = await sql();
    const grant = await db<{ ok: number }>`
      select 1 as ok from sealed_grant
      where wallet = ${data.wallet} and nonce = ${data.nonce} and expires_at > now()
    `;
    if (!grant.length) return { ok: false as const, error: "That wallet has not signed this account." };
    const admitted = (await pyJson(
      "senda_account",
      JSON.stringify({ op: "profile", name: data.name, badge: "", stickers: [] }),
    )) as { ok?: boolean; name?: string; error?: string };
    if (!admitted.ok) return { ok: false as const, error: admitted.error || "That name was refused." };
    const lang = data.lang || "en";
    await db`
      insert into wallet_account (wallet, display_name, lang)
      values (${data.wallet}, ${admitted.name || ""}, ${lang})
      on conflict (wallet) do update set
        display_name = excluded.display_name,
        lang = excluded.lang,
        updated_at = now()
    `;
    return { ok: true as const, displayName: admitted.name || "" };
  });
