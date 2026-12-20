/** Desk math from numbers already on the tape or the candles. No invented prints. */

export type ScanRow = {
  id?: string;
  symbol: string;
  name?: string;
  price: number;
  change: number | null;
  volume?: number;
  liq?: number;
};

export function scanRank(rows: ScanRow[], query = ""): ScanRow[] {
  const q = query.trim().toLowerCase();
  return rows
    .filter((row) => row.price > 0 && (!q || `${row.symbol} ${row.name || ""}`.toLowerCase().includes(q)))
    .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || (b.volume ?? 0) - (a.volume ?? 0));
}

/** Share of this tape that is up. Not a fear index. */
export function tapeSentiment(rows: ScanRow[]): { up: number; down: number; flat: number; score: number | null } {
  const live = rows.filter((row) => row.price > 0 && row.change != null);
  const up = live.filter((row) => (row.change ?? 0) > 0).length;
  const down = live.filter((row) => (row.change ?? 0) < 0).length;
  const flat = live.length - up - down;
  return { up, down, flat, score: live.length ? Math.round((up / live.length) * 100) : null };
}

export function sma(closes: number[], n: number): number | null {
  if (!(n > 0) || closes.length < n) return null;
  const slice = closes.slice(-n);
  return slice.reduce((a, b) => a + b, 0) / n;
}

export function rsi(closes: number[], n = 14): number | null {
  if (closes.length < n + 1) return null;
  let gain = 0;
  let loss = 0;
  for (let i = closes.length - n; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  if (loss === 0) return 100;
  const rs = gain / loss;
  return 100 - 100 / (1 + rs);
}

export function corr(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 5) return null;
  const xs = a.slice(-n);
  const ys = b.slice(-n);
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const x = xs[i] - mx;
    const y = ys[i] - my;
    num += x * y;
    dx += x * x;
    dy += y * y;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

export function returns(closes: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < closes.length; i += 1) {
    if (closes[i - 1] > 0) out.push((closes[i] - closes[i - 1]) / closes[i - 1]);
  }
  return out;
}

/** 5th percentile of candle returns, times the dollars at risk. Null under 8 closes. */
export function var95(closes: number[], usd: number): { ret: number; usd: number } | null {
  const rets = returns(closes);
  if (rets.length < 8 || !(usd > 0)) return null;
  const sorted = [...rets].sort((a, b) => a - b);
  const at = Math.max(0, Math.floor(sorted.length * 0.05));
  const ret = sorted[at];
  return { ret, usd: Math.abs(ret) * usd };
}

export function sizeFromRisk(equity: number, riskPct: number, stopPct: number): { usd: number; why: string } | { error: string } {
  if (!(equity > 0)) return { error: "No equity." };
  if (!(riskPct > 0) || riskPct > 100) return { error: "Risk is a percent of equity, above 0 and at most 100." };
  if (!(stopPct > 0) || stopPct > 100) return { error: "Stop is a percent from entry, above 0 and at most 100." };
  const usd = (equity * (riskPct / 100)) / (stopPct / 100);
  return { usd, why: `${riskPct}% of $${equity.toFixed(2)} is $${((equity * riskPct) / 100).toFixed(2)}. A ${stopPct}% stop sizes $${usd.toFixed(2)}.` };
}

export function liqDistance(mark: number, liq: number): number | null {
  if (!(mark > 0) || !(liq > 0)) return null;
  return (mark - liq) / mark;
}
