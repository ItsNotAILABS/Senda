/** One order, several wallets. They sign one at a time. An empty list means the wallet already connected. */

export type TradeSeat = {
  address: string;
  name: string;
  walletId?: string;
};

export type Leg = TradeSeat & { usd: number };

const KEY = "senda.trade.seats.v1";

export function planLegs(total: number, seats: TradeSeat[]): { ok: true; legs: Leg[] } | { ok: false; why: string } {
  const rows = seats.filter((row) => row.address.length >= 32);
  if (rows.length < 2) return { ok: false, why: "One wallet signs as it does now." };
  const each = Math.floor((total / rows.length) * 100) / 100;
  if (!(each >= 1)) return { ok: false, why: "Each wallet needs at least $1. Raise the size, or leave one wallet on." };
  return { ok: true, legs: rows.map((row) => ({ ...row, usd: each })) };
}

export function readTradeSeats(): TradeSeat[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) || "[]") as TradeSeat[];
    return Array.isArray(rows) ? rows.filter((row) => row && typeof row.address === "string" && row.address.length >= 32) : [];
  } catch {
    return [];
  }
}

export function writeTradeSeats(rows: TradeSeat[]) {
  if (typeof localStorage === "undefined") return;
  const next = rows.filter((row, i) => row.address && rows.findIndex((item) => item.address === row.address) === i).slice(0, 8);
  localStorage.setItem(KEY, JSON.stringify(next));
}

/** Same extension, different account: do not connect again. A different app may open, alone. */
export function nextAsk(live: string, leg: TradeSeat, previousWalletId: string): "sign" | "switch" | "open" {
  if (live && live === leg.address) return "sign";
  if (!leg.walletId || leg.walletId === previousWalletId) return "switch";
  return "open";
}
