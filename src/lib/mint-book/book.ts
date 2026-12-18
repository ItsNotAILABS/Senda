/** The lease, one row per mint. Open this file when a token is wrong. */

import { sourceNames, type SourceId } from "@/lib/mint-book/gates";

export type LeaseCode = 1 | 2 | 3 | 4;

export type LeaseRow = {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  sources: SourceId[];
  code: LeaseCode;
  price: number;
  impact: number;
};

export type LeaseBook = {
  measuredAt: string;
  sources: Record<string, number>;
  proposed: number;
  priced: number;
  admitted: number;
  rows: LeaseRow[];
};

const FILE = new URL("./catalog.json", import.meta.url);
const CODE: Record<number, LeaseCode> = { 1: 1, 2: 2, 3: 3, 4: 4 };

let cache: { mtime: number; book: LeaseBook; byMint: Map<string, LeaseRow> } | null = null;

function empty(): LeaseBook {
  return { measuredAt: "", sources: {}, proposed: 0, priced: 0, admitted: 0, rows: [] };
}

function load(): { book: LeaseBook; byMint: Map<string, LeaseRow> } {
  if (typeof window !== "undefined") return { book: empty(), byMint: new Map() };
  const fs = Function("return require('node:fs')")() as {
    readFileSync: (path: URL, enc: "utf8") => string;
    statSync: (path: URL) => { mtimeMs: number };
  };
  let mtime = 0;
  try {
    mtime = fs.statSync(FILE).mtimeMs;
  } catch {
    return { book: empty(), byMint: new Map() };
  }
  if (cache && cache.mtime === mtime) return cache;
  let raw: {
    measuredAt?: string;
    sources?: Record<string, number>;
    proposed?: number;
    priced?: number;
    admitted?: number;
    rows?: unknown[];
  };
  try {
    raw = JSON.parse(fs.readFileSync(FILE, "utf8")) as typeof raw;
  } catch {
    return { book: empty(), byMint: new Map() };
  }
  const rows: LeaseRow[] = [];
  const byMint = new Map<string, LeaseRow>();
  for (const item of raw.rows || []) {
    if (!Array.isArray(item) || item.length < 8) continue;
    const code = CODE[Number(item[5])] || 2;
    const row: LeaseRow = {
      mint: String(item[0]),
      symbol: String(item[1]),
      name: String(item[2]),
      decimals: Number(item[3]) || 0,
      sources: sourceNames(Number(item[4]) || 0),
      code,
      price: Number(item[6]) || 0,
      impact: Number(item[7]) || 0,
    };
    rows.push(row);
    byMint.set(row.mint, row);
  }
  const book: LeaseBook = {
    measuredAt: raw.measuredAt || "",
    sources: raw.sources || {},
    proposed: Number(raw.proposed) || rows.length,
    priced: Number(raw.priced) || 0,
    admitted: Number(raw.admitted) || rows.filter((row) => row.code === 1).length,
    rows,
  };
  cache = { mtime, book, byMint };
  return cache;
}

export function leaseStatus() {
  const { book } = load();
  return {
    measuredAt: book.measuredAt,
    sources: book.sources,
    proposed: book.proposed,
    priced: book.priced,
    admitted: book.admitted,
  };
}

export function leaseByMint(mint: string): LeaseRow | null {
  return load().byMint.get(mint.trim()) ?? null;
}

export function searchLease(q: string, limit = 12): LeaseRow[] {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  const { book, byMint } = load();
  const exact = byMint.get(q.trim());
  if (exact) return [exact];
  const hits: LeaseRow[] = [];
  for (const row of book.rows) {
    const symbol = row.symbol.toLowerCase();
    if (symbol === needle || symbol.startsWith(needle) || row.name.toLowerCase().includes(needle)) hits.push(row);
  }
  hits.sort((a, b) => Number(b.code === 1) - Number(a.code === 1) || a.symbol.localeCompare(b.symbol));
  return hits.slice(0, limit);
}
