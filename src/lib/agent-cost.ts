/** What a user pays for an agent, and what the desk pays when many of them show up. A trade is not in this number. The wallet still signs that. */

export const TURNS = [
  { id: "grok-4.3", name: "Brief", usd: 0.01 },
  { id: "grok-4.20-0309-non-reasoning", name: "Fast", usd: 0.01 },
  { id: "grok-4.5", name: "Desk", usd: 0.02 },
  { id: "grok-4.20-0309-reasoning", name: "Reason", usd: 0.04 },
  { id: "grok-4.6", name: "Pro", usd: 0.05 },
  { id: "grok-4.7", name: "Floor", usd: 0.08 },
] as const;

/** A working day used for the seat table. Not a cap. */
export const DAY_TURNS = 20;

export const SEATS = [10, 20, 30, 40, 100, 1000] as const;

export function turnUsd(model: string): number {
  return TURNS.find((row) => row.id === model)?.usd ?? 0.02;
}

export function turnCents(model: string): number {
  return Math.round(turnUsd(model) * 100);
}

export function seatBill(users: number, turnsEach = DAY_TURNS, usd = 0.02) {
  const n = Math.max(0, Math.floor(users));
  const turns = n * turnsEach;
  const perUser = Math.round(turnsEach * usd * 100) / 100;
  const desk = Math.round(turns * usd * 100) / 100;
  return { users: n, turns, perUser, desk };
}

export function billSeats(usd = 0.02) {
  return SEATS.map((users) => seatBill(users, DAY_TURNS, usd));
}
