/** Price, percent, and quantity alerts. This phone only. The tab has to stay open for a price. */

export type AlertKind = "price" | "pct" | "qty";

export type PriceAlert = {
  id: string;
  mint: string;
  symbol: string;
  side: "above" | "below";
  price: number;
  kind?: AlertKind;
  qty?: number;
};

const KEY = "senda.alerts.v1";

export function loadAlerts(): PriceAlert[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) || "[]") as PriceAlert[];
    return Array.isArray(rows) ? rows.filter((row) => row.mint && (row.price > 0 || (row.qty || 0) > 0)) : [];
  } catch {
    return [];
  }
}

export function saveAlerts(rows: PriceAlert[]) {
  localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 40)));
}

export function armAlert(row: Omit<PriceAlert, "id">): PriceAlert[] {
  const id = `${row.mint}:${row.kind || "price"}:${row.side}:${row.price}:${row.qty || 0}`;
  const next = [{ ...row, id }, ...loadAlerts().filter((item) => item.id !== id)];
  saveAlerts(next);
  return loadAlerts();
}

export function dropAlert(id: string): PriceAlert[] {
  const next = loadAlerts().filter((row) => row.id !== id);
  saveAlerts(next);
  return next;
}

export function priceHit(row: PriceAlert, px: number): boolean {
  if (row.kind === "qty" || !(px > 0) || !(row.price > 0)) return false;
  return row.side === "above" ? px >= row.price : px <= row.price;
}

export function qtyHit(row: PriceAlert, held: number): boolean {
  if (row.kind !== "qty" || !(row.qty && row.qty > 0)) return false;
  return row.side === "above" ? held >= row.qty : held > 0 && held <= row.qty;
}

/** A percent off the live mark, stored as the price that fires. */
export function priceFromPct(mark: number, side: "above" | "below", pct: number): number {
  if (!(mark > 0) || !(pct > 0)) return 0;
  const move = mark * (pct / 100);
  return side === "above" ? mark + move : Math.max(mark - move, 0);
}
