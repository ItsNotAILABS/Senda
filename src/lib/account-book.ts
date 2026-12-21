/** Every wallet that is open, plus every address already linked. One of them is the signer. The others stay. */

import { claimBlob, deskOwner, writeBlob } from "@/lib/desk-bind";

export type Seat = {
  key: string;
  name: string;
  address: string;
  chain: "solana" | "evm";
  live: boolean;
  walletId?: string;
};

export function seatKey(chain: string, address: string): string {
  return `${chain}:${address}`;
}

export function mergeSeats(
  linked: Array<{ label?: string; address?: string; kind?: string }>,
  live: Array<{ name: string; address: string; chain: "solana" | "evm"; id?: string }>,
): Seat[] {
  const out: Seat[] = [];
  const seen = new Set<string>();
  for (const row of live) {
    if (!row.address) continue;
    const key = seatKey(row.chain, row.address);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ key, name: row.name, address: row.address, chain: row.chain, live: true, walletId: row.id });
  }
  for (const row of linked) {
    const address = row.address || "";
    if (!address) continue;
    const chain = row.kind === "evm" ? "evm" : "solana";
    const key = seatKey(chain, address);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ key, name: row.label || (chain === "evm" ? "Ethereum" : "Solana"), address, chain, live: false });
  }
  return out;
}

/** The address the person picked, if it is still on the desk. Otherwise the wallet that is open. */
export function activeSeat(seats: Seat[], chosen: string): Seat | null {
  const hit = seats.find((row) => row.address === chosen);
  if (hit) return hit;
  return seats.find((row) => row.live && row.chain === "solana") || seats.find((row) => row.chain === "solana") || null;
}

/** A refusal in the wallet is the person. Anything else can try the other router. */
export function userStopped(message: string): boolean {
  return /user reject|rejected the request|declin|cancel|request was denied|closed the/i.test(message);
}

export type AccountFill = {
  id: string;
  at: number;
  desk: string;
  symbol: string;
  side: "buy" | "sell" | "send" | "receive";
  usd: number;
  sig?: string;
};

const FILLS = "senda.account.v1";

export function listFills(): AccountFill[] {
  if (typeof window === "undefined") return [];
  try {
    const text = deskOwner() ? claimBlob(FILLS) : localStorage.getItem(FILLS);
    const raw = JSON.parse(text || "[]") as AccountFill[];
    return Array.isArray(raw) ? raw.filter((row) => row && typeof row.symbol === "string" && typeof row.usd === "number") : [];
  } catch {
    return [];
  }
}

export function noteFill(row: Omit<AccountFill, "id" | "at">): AccountFill {
  const next: AccountFill = { ...row, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at: Date.now() };
  if (typeof window === "undefined") return next;
  const rows = [next, ...listFills()].slice(0, 200);
  try {
    if (deskOwner()) writeBlob(FILLS, JSON.stringify(rows));
    else localStorage.setItem(FILLS, JSON.stringify(rows));
  } catch {
    /* quota */
  }
  window.dispatchEvent(new Event("senda-account"));
  return next;
}
