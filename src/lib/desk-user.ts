/** A user is a wallet. Another wallet does not read it. The phone is not the user. */

export type DeskLang = "en" | "es";

export type DeskUser = {
  wallet: string;
  lang: DeskLang;
};

const WALLET = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function openUser(wallet: string, lang: string): { ok: true; user: DeskUser } | { ok: false; error: string } {
  if (!WALLET.test(wallet)) return { ok: false, error: "Not a wallet." };
  return { ok: true, user: { wallet, lang: lang === "es" ? "es" : "en" } };
}

export function readUser(caller: string, row: DeskUser | null): DeskUser | null {
  if (!row || caller !== row.wallet) return null;
  return row;
}
