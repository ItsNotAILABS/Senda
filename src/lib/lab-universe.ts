/** One snapshot. tokens(), token(symbol), and holdings() all read this. The scan is the Python screen, in the same order. */

export type SnapToken = {
  symbol: string;
  mint: string;
  price: number;
  change24h: number | null;
  vol24h: number | null;
};

export type SnapHolding = { symbol: string; mint: string; ui: number };

export type UniverseScan = {
  universe: number;
  liquid: number;
  gainers: SnapToken[];
  losers: SnapToken[];
  ms: number;
};

const MILLION = 1_000_000;

export function tokensOf(rows: SnapToken[]): SnapToken[] {
  const seen = new Set<string>();
  const out: SnapToken[] = [];
  for (const row of rows) {
    if (!row.mint || !row.symbol || !(row.price > 0) || seen.has(row.mint)) continue;
    seen.add(row.mint);
    out.push(row);
  }
  return out;
}

export function tokenOf(rows: SnapToken[], symbol: string): SnapToken | null {
  const want = symbol.trim().toUpperCase();
  return rows.find((row) => row.symbol.toUpperCase() === want) ?? null;
}

/** Holdings that are also in the snapshot. A mint the book does not list is not counted. */
export function holdingsOf(rows: SnapToken[], held: SnapHolding[]): SnapHolding[] {
  const byMint = new Set(rows.map((row) => row.mint));
  return held.filter((row) => row.ui > 0 && byMint.has(row.mint));
}

/** Volume over $1M, then change from high to low. Gainers are the first five. Losers are the last five. */
export function scanUniverse(rows: SnapToken[]): UniverseScan {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const book = tokensOf(rows);
  const liquid = book.filter((row) => (row.vol24h || 0) > MILLION);
  liquid.sort((a, b) => (b.change24h || 0) - (a.change24h || 0));
  const ended = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    universe: book.length,
    liquid: liquid.length,
    gainers: liquid.slice(0, 5),
    losers: liquid.slice(-5),
    ms: Math.round((ended - started) * 100) / 100,
  };
}

function money(n: number | null): string {
  return `$${Math.round(n || 0).toLocaleString("en-US")}`;
}

export function printScan(scan: UniverseScan, held: number, sol: SnapToken | null): string {
  const line = (row: SnapToken) =>
    `  ${row.symbol.padEnd(10)} ${(row.change24h || 0) >= 0 ? "+" : ""}${(row.change24h || 0).toFixed(2).padStart(7)}%   $${row.price.toLocaleString("en-US", { minimumFractionDigits: 6, maximumFractionDigits: 6 })}   vol ${money(row.vol24h)}`;
  const parts = [
    `${scan.universe} instruments in the snapshot · ${scan.liquid} trade over $1M/day`,
    "",
    "TOP GAINERS (>$1M volume)",
    ...scan.gainers.map(line),
    "",
    "TOP LOSERS",
    ...scan.losers.map(line),
    "",
    `wallet holdings in snapshot: ${held}`,
    sol ? `token('SOL') ${sol.price.toLocaleString("en-US", { maximumFractionDigits: 6 })}  ${((sol.change24h || 0) >= 0 ? "+" : "")}${(sol.change24h || 0).toFixed(2)}%` : "token('SOL') is not in this snapshot",
    `scanned in ${scan.ms} ms`,
  ];
  return parts.join("\n");
}
