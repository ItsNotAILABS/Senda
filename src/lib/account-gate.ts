/** Python decides what an account may store. The database only sees a row that passed. */

import { pyJson } from "@/lib/host-engine";

export async function admitAddress(kind: "solana" | "evm", address: string): Promise<{ ok: true; address: string } | { ok: false; error: string }> {
  const body = (await pyJson("senda_account", JSON.stringify({ op: "address", kind, address }))) as {
    ok?: boolean;
    address?: string;
    error?: string;
  };
  if (!body.ok || !body.address) return { ok: false, error: body.error || "That address was refused." };
  return { ok: true, address: body.address };
}

export async function admitProfile(input: { name: string; badge: string; stickers: string[] }): Promise<
  { ok: true; name: string; badge: string; stickers: string[] } | { ok: false; error: string }
> {
  const body = (await pyJson("senda_account", JSON.stringify({ op: "profile", ...input }))) as {
    ok?: boolean;
    name?: string;
    badge?: string;
    stickers?: string[];
    error?: string;
  };
  if (!body.ok || !Array.isArray(body.stickers)) return { ok: false, error: body.error || "That profile was refused." };
  return { ok: true, name: body.name || "", badge: body.badge || "", stickers: body.stickers };
}
