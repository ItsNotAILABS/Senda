/** Compare one name across the books already on the ticket, and sketch an isolated liquidation. The sketch is not a venue quote. */

export type MarkRow = { symbol: string; book: string; price: number };

const PERP_BOOKS = new Set(["Hyperliquid", "Pacifica", "Phoenix", "JupPerps", "Okx", "Dydx", "Spot", "Crypto"]);

export function normSymbol(symbol: string): string {
  return symbol.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function sameMarks(rows: MarkRow[], symbol: string): MarkRow[] {
  const key = normSymbol(symbol);
  if (!key) return [];
  const seen = new Set<string>();
  const out: MarkRow[] = [];
  for (const row of rows) {
    if (!PERP_BOOKS.has(row.book) || !(row.price > 0) || normSymbol(row.symbol) !== key) continue;
    const id = `${row.book}:${key}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out.sort((a, b) => b.price - a.price);
}

export function gapBps(here: number, there: number): number | null {
  if (!(here > 0) || !(there > 0)) return null;
  return ((there - here) / here) * 10_000;
}

/** Isolated sketch. Maintenance is 0.5%. A long is liquidated before the collateral is gone. */
export function sketchLiq(mark: number, leverage: number, side: "long" | "short"): number {
  if (!(mark > 0) || !(leverage >= 1.1) || leverage > 20) return 0;
  const room = 1 / leverage - 0.005;
  if (!(room > 0)) return 0;
  return side === "long" ? mark * (1 - room) : mark * (1 + room);
}

/** A yes price is a probability. Spending USDC buys 1/price shares that pay $1 if yes. */
export function yesPayout(price: number, spend: number): { shares: number; pays: number } | null {
  if (!(price > 0) || price >= 1 || !(spend > 0)) return null;
  const shares = spend / price;
  return { shares, pays: shares };
}

export function liqRoom(mark: number, liq: number, side: "long" | "short"): number | null {
  if (!(mark > 0) || !(liq > 0)) return null;
  const gap = side === "long" ? mark - liq : liq - mark;
  return (gap / mark) * 100;
}

/** Opening yes price of an LMSR. b is the depth, in shares. Equal inventory opens at 50¢. */
export function lmsrYes(qYes: number, qNo: number, b = 100): number {
  if (!(b > 0)) return 0;
  const ey = Math.exp(qYes / b);
  const en = Math.exp(qNo / b);
  const sum = ey + en;
  return sum > 0 ? ey / sum : 0;
}

/** USDC a maker would charge to sell `buyYes` shares into that inventory. Not a live fill. */
export function lmsrCost(qYes: number, qNo: number, buyYes: number, b = 100): number {
  if (!(b > 0) || !(buyYes > 0)) return 0;
  const cost = (qy: number, qn: number) => b * Math.log(Math.exp(qy / b) + Math.exp(qn / b));
  return cost(qYes + buyYes, qNo) - cost(qYes, qNo);
}
