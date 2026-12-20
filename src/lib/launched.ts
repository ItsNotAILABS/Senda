/** Coins minted on this desk. Jupiter does not know them until a pool exists. Search still has to find the ticker. */

export type LaunchKind = "solo" | "usdc" | "sol" | "fund";

export type Launched = {
  mint: string;
  symbol: string;
  name: string;
  supply: number;
  valuation: number;
  at: number;
  kind?: LaunchKind;
  pool?: string;
  /** curve: Raydium LaunchLab. pool: Raydium CPMM. The trade ticket uses this, not Jupiter. */
  market?: "curve" | "pool";
  /** Seconds passed to Raydium cliff and unlock. Zero means none. A USDC pair only records this. */
  lockSeconds?: number;
  /** SHA-256 of mint, symbol, kind, lock, and time. */
  receipt?: string;
};

const KEY = "senda.launched.v1";

export function launched(): Launched[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((row): row is Launched => {
      if (!row || typeof row !== "object") return false;
      const item = row as Launched;
      return typeof item.mint === "string" && item.mint.length >= 32 && typeof item.symbol === "string";
    });
  } catch {
    return [];
  }
}

export function notePool(mint: string, pool: string) {
  const next = launched().map((row) => (row.mint === mint ? { ...row, pool } : row));
  localStorage.setItem(KEY, JSON.stringify(next));
}

export function rememberLaunch(row: Launched) {
  const next = [row, ...launched().filter((item) => item.mint !== row.mint)].slice(0, 40);
  localStorage.setItem(KEY, JSON.stringify(next));
}

export function findLaunched(q: string): Launched[] {
  const needle = q.trim().toLowerCase();
  if (needle.length < 1) return [];
  return launched().filter((row) => {
    const symbol = row.symbol.toLowerCase();
    const name = row.name.toLowerCase();
    return symbol.includes(needle) || name.includes(needle) || row.mint.toLowerCase().startsWith(needle);
  });
}
