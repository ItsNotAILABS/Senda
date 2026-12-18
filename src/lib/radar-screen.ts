/** Ranking math for the tape. No network. */

export type RadarHit = {
  id: string;
  symbol: string;
  name: string;
  price: number;
  change: number | null;
  volume: number;
  liquidity: number;
  holders: number;
  mcap: number;
  traders: number;
};

export type RadarBoard = {
  priced: number;
  withChange: number;
  up: number;
  down: number;
  volumeKnown: number;
  holdersKnown: number;
  mcapKnown: number;
  buckets: { label: string; n: number }[];
  gainers: RadarHit[];
  losers: RadarHit[];
  volume: RadarHit[];
  deep: RadarHit[];
};

type TapeLike = {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  volume?: number;
  liquidity?: number;
  holders?: number;
  mcap?: number;
  traders?: number;
};

function hit(row: TapeLike): RadarHit | null {
  if (!(row.price && row.price > 0) || !row.symbol) return null;
  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name || row.symbol,
    price: row.price,
    change: row.change,
    volume: row.volume ?? 0,
    liquidity: row.liquidity ?? 0,
    holders: row.holders ?? 0,
    mcap: row.mcap ?? 0,
    traders: row.traders ?? 0,
  };
}

function top(rows: RadarHit[], pick: (row: RadarHit) => number, limit = 20): RadarHit[] {
  return [...rows].sort((a, b) => pick(b) - pick(a)).slice(0, limit);
}

export function screenTape(rows: TapeLike[]): RadarBoard {
  const priced = rows.map(hit).filter((row): row is RadarHit => Boolean(row));
  const moved = priced.filter((row) => row.change != null);
  const buckets = [
    { label: "< -20%", n: 0 },
    { label: "-20 – -5", n: 0 },
    { label: "-5 – 0", n: 0 },
    { label: "0 – 5", n: 0 },
    { label: "5 – 20", n: 0 },
    { label: "> 20%", n: 0 },
  ];
  for (const row of moved) {
    const n = row.change ?? 0;
    const i = n < -20 ? 0 : n < -5 ? 1 : n < 0 ? 2 : n < 5 ? 3 : n < 20 ? 4 : 5;
    buckets[i].n += 1;
  }
  return {
    priced: priced.length,
    withChange: moved.length,
    up: moved.filter((row) => (row.change ?? 0) > 0).length,
    down: moved.filter((row) => (row.change ?? 0) < 0).length,
    volumeKnown: priced.filter((row) => row.volume > 0).length,
    holdersKnown: priced.filter((row) => row.holders > 0).length,
    mcapKnown: priced.filter((row) => row.mcap > 0).length,
    buckets,
    gainers: top(moved, (row) => row.change ?? 0),
    losers: top(moved, (row) => -(row.change ?? 0)),
    volume: top(priced.filter((row) => row.volume > 0), (row) => row.volume),
    deep: top(priced.filter((row) => row.liquidity > 0), (row) => row.liquidity),
  };
}

export type ScreenSort = "change" | "volume" | "liquidity" | "holders" | "mcap" | "traders" | "price";
export type ScreenLens = "all" | "up" | "down" | "volume" | "holders";

const KEY: Record<ScreenSort, (row: RadarHit) => number> = {
  change: (row) => row.change ?? -1e12,
  volume: (row) => row.volume,
  liquidity: (row) => row.liquidity,
  holders: (row) => row.holders,
  mcap: (row) => row.mcap,
  traders: (row) => row.traders,
  price: (row) => row.price,
};

/** One page of the whole priced book. The phone never receives the full list. */
export function pageTape(
  rows: TapeLike[],
  query: { q?: string; lens?: ScreenLens; sort?: ScreenSort; page?: number; size?: number },
): { board: RadarBoard; total: number; page: number; pages: number; rows: RadarHit[] } {
  const board = screenTape(rows);
  const q = (query.q || "").trim().toLowerCase();
  const lens = query.lens || "all";
  const sort = query.sort || "change";
  const size = Math.min(60, Math.max(10, query.size || 30));
  let pool = rows.map(hit).filter((row): row is RadarHit => Boolean(row));
  if (q) pool = pool.filter((row) => `${row.symbol} ${row.name}`.toLowerCase().includes(q));
  if (lens === "up") pool = pool.filter((row) => (row.change ?? 0) > 0);
  if (lens === "down") pool = pool.filter((row) => (row.change ?? 0) < 0);
  if (lens === "volume") pool = pool.filter((row) => row.volume > 0);
  if (lens === "holders") pool = pool.filter((row) => row.holders > 0);
  pool.sort((a, b) => KEY[sort](b) - KEY[sort](a) || a.symbol.localeCompare(b.symbol));
  const pages = Math.max(1, Math.ceil(pool.length / size));
  const page = Math.min(Math.max(0, query.page || 0), pages - 1);
  return { board, total: pool.length, page, pages, rows: pool.slice(page * size, page * size + size) };
}
