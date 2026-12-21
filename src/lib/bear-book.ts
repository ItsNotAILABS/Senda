/** Bearers this phone issued. The code is the key, so losing the screen used to lose the money. */

import type { Carrier } from "@/lib/bear-link";
import { postNotice } from "@/lib/notices";

const KEY = "senda.bearers.v1";

export type InstrumentKind = "ticket" | "voucher" | "time" | "split" | "veil" | "vault";

export type KeptBear = {
  owner: string;
  token: string;
  carrier: Carrier;
  signature: string;
  at: number;
  kind?: InstrumentKind;
  face?: number;
  piece?: "single" | "twin" | "line";
  unlock?: number;
  slice?: number;
  parts?: number;
  noteShare?: string;
  cardShare?: string;
};

function read(): KeptBear[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) || "[]") as KeptBear[];
    return Array.isArray(rows) ? rows.filter((row) => row && typeof row.token === "string" && row.token.length > 20) : [];
  } catch {
    return [];
  }
}

function write(rows: KeptBear[]) {
  localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 40)));
}

export function keptBears(owner = ""): KeptBear[] {
  const rows = read().sort((a, b) => b.at - a.at);
  if (!owner) return rows;
  return rows.filter((row) => !row.owner || row.owner === owner);
}

export function keepBear(row: KeptBear) {
  const next = read().filter((item) => item.token !== row.token);
  write([{ ...row, at: row.at || Date.now() }, ...next]);
}

export function stampBear(token: string, patch: Partial<Omit<KeptBear, "token" | "at">>) {
  write(read().map((row) => (row.token === token ? { ...row, ...patch } : row)));
}

export function dropBear(token: string) {
  write(read().filter((row) => row.token !== token));
}

const SEEN = "senda.bear.seen";

/** The issuer's phone only learns a claim by reading the code again. Say it once when a balance hits zero. */
export function noteEmptied(address: string, label: string, usd: number) {
  if (typeof localStorage === "undefined" || !address) return;
  let seen: Record<string, number> = {};
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN) || "{}") as Record<string, number>;
    if (raw && typeof raw === "object") seen = raw;
  } catch {
    seen = {};
  }
  const prev = seen[address];
  seen[address] = usd;
  try {
    localStorage.setItem(SEEN, JSON.stringify(seen));
  } catch {
    /* the read still happened */
  }
  if (typeof prev === "number" && prev > 0 && !(usd > 0)) {
    postNotice({
      kind: "funds",
      title: "A bearer left the code",
      body: `${label || "A bearer"} is empty. The USDC is not in that code anymore.`,
    });
  }
}
