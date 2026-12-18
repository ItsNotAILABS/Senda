/** Walk-forward pullback. A bar is only used after it has closed. A stop and a target in the same bar counts as the stop. */

import {
  PULLBACK_COST,
  PULLBACK_FAST,
  PULLBACK_MIN_BARS,
  PULLBACK_RSI,
  PULLBACK_RSI_CEIL,
  PULLBACK_RSI_FLOOR,
  PULLBACK_RSI_SHORT,
  PULLBACK_SLOW,
  PULLBACK_STOP_ATR,
  PULLBACK_TARGET_ATR,
} from "./desk-protocol.ts";

export type AlgoBar = { time: number; high: number; low: number; close: number };

export type AlgoReport =
  | {
      ok: true;
      trades: number;
      winRate: number;
      expectancyR: number;
      profitFactor: number;
      maxDdR: number;
      side: "buy" | "sell";
      rule: string;
      line: string;
    }
  | { ok: false; line: string };

const COST = PULLBACK_COST;

/** Hourly unless they named the bar. */
export function barSpan(text: string): "15" | "60" | "240" | "1D" {
  if (/\b15\s*-?\s*(m|min|minute)\b/i.test(text)) return "15";
  if (/\b4\s*-?\s*(h|hr|hour)\b/i.test(text)) return "240";
  if (/\b(daily|1\s*d|swing)\b/i.test(text)) return "1D";
  return "60";
}

function ema(values: number[], period: number): number[] {
  const out = values.map(() => Number.NaN);
  const k = 2 / (period + 1);
  let prev = Number.NaN;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) continue;
    if (i === period - 1) {
      prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
      out[i] = prev;
      continue;
    }
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function rsi(values: number[], period = 14): number[] {
  const out = values.map(() => Number.NaN);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

function atr(bars: AlgoBar[], period = 14): number[] {
  const out = bars.map(() => Number.NaN);
  if (bars.length <= period) return out;
  let prev = 0;
  for (let i = 1; i <= period; i++) {
    prev += Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
  }
  prev /= period;
  out[period] = prev;
  for (let i = period + 1; i < bars.length; i++) {
    const tr = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close));
    prev = (prev * (period - 1) + tr) / period;
    out[i] = prev;
  }
  return out;
}

/**
 * Long only when price is above the 50 EMA and RSI crosses back through 45.
 * Short is the mirror. Stop is 1.5 ATR. Target is 2.2 times that risk.
 * Twelve basis points round-trip is taken out of every trade.
 */
export function pullback(bars: AlgoBar[]): AlgoReport {
  const rows = bars.filter((bar) => bar.close > 0 && bar.high >= bar.low);
  if (rows.length < PULLBACK_MIN_BARS) return { ok: false, line: "Need 60 closed bars before this strategy can be simulated." };
  const closes = rows.map((bar) => bar.close);
  const e20 = ema(closes, PULLBACK_FAST);
  const e50 = ema(closes, PULLBACK_SLOW);
  const rs = rsi(closes);
  const risk = atr(rows);
  const taken: { r: number; side: "buy" | "sell" }[] = [];
  let open: { side: "buy" | "sell"; entry: number; stop: number; target: number; risk: number } | null = null;
  for (let i = 51; i < rows.length; i++) {
    const bar = rows[i];
    if (open) {
      const stopped = open.side === "buy" ? bar.low <= open.stop : bar.high >= open.stop;
      const reached = open.side === "buy" ? bar.high >= open.target : bar.low <= open.target;
      if (stopped || reached) {
        const exit = stopped ? open.stop : open.target;
        const raw = open.side === "buy" ? (exit - open.entry) / open.risk : (open.entry - exit) / open.risk;
        const cost = (COST * open.entry) / open.risk;
        taken.push({ r: raw - cost, side: open.side });
        open = null;
      }
      continue;
    }
    const up = e20[i] > e50[i] && bar.close > e50[i] && rs[i - 1] < PULLBACK_RSI && rs[i] >= PULLBACK_RSI && rs[i] < PULLBACK_RSI_CEIL;
    const down = e20[i] < e50[i] && bar.close < e50[i] && rs[i - 1] > PULLBACK_RSI_SHORT && rs[i] <= PULLBACK_RSI_SHORT && rs[i] > PULLBACK_RSI_FLOOR;
    if (!up && !down) continue;
    const unit = risk[i];
    if (!(unit > 0)) continue;
    const side: "buy" | "sell" = up ? "buy" : "sell";
    const entry = bar.close;
    open = {
      side,
      entry,
      stop: side === "buy" ? entry - PULLBACK_STOP_ATR * unit : entry + PULLBACK_STOP_ATR * unit,
      target: side === "buy" ? entry + PULLBACK_TARGET_ATR * unit : entry - PULLBACK_TARGET_ATR * unit,
      risk: 1.5 * unit,
    };
  }
  if (!taken.length) {
    return {
      ok: true,
      trades: 0,
      winRate: 0,
      expectancyR: 0,
      profitFactor: 0,
      maxDdR: 0,
      side: "buy",
      rule: "Pullback. Long above the 50 EMA when RSI crosses 45. Short is the mirror. Stop 1.5 ATR, target 2.2R. No setup fired on these bars.",
      line: "Simulated on the closed bars. No pullback fired, so nothing is worth deploying.",
    };
  }
  const wins = taken.filter((row) => row.r > 0);
  const losses = taken.filter((row) => row.r <= 0);
  const expectancyR = taken.reduce((sum, row) => sum + row.r, 0) / taken.length;
  const gain = wins.reduce((sum, row) => sum + row.r, 0);
  const loss = Math.abs(losses.reduce((sum, row) => sum + row.r, 0));
  const profitFactor = loss > 0 ? gain / loss : gain > 0 ? 99 : 0;
  let equity = 0;
  let peak = 0;
  let maxDdR = 0;
  for (const row of taken) {
    equity += row.r;
    peak = Math.max(peak, equity);
    maxDdR = Math.min(maxDdR, equity - peak);
  }
  const buys = taken.filter((row) => row.side === "buy").length;
  const side: "buy" | "sell" = buys >= taken.length - buys ? "buy" : "sell";
  const winRate = wins.length / taken.length;
  const thin = taken.length < 8;
  const noun = taken.length === 1 ? "closed trade" : "closed trades";
  const line = thin
    ? `${taken.length} ${noun}. That sample is too small to deploy. Win rate ${(winRate * 100).toFixed(0)}%, expectancy ${expectancyR.toFixed(2)}R after 12 bps.`
    : `${taken.length} ${noun}. Win rate ${(winRate * 100).toFixed(0)}%. Expectancy ${expectancyR.toFixed(2)}R. Profit factor ${profitFactor.toFixed(2)}. Worst dip ${maxDdR.toFixed(1)}R. ${expectancyR > 0 ? "The sample paid." : "The sample lost. Do not deploy it."}`;
  return {
    ok: true,
    trades: taken.length,
    winRate,
    expectancyR: Math.round(expectancyR * 100) / 100,
    profitFactor: Math.round(profitFactor * 100) / 100,
    maxDdR: Math.round(maxDdR * 100) / 100,
    side,
    rule: "Pullback. Long only above the 50 EMA, when the 20 is above it and RSI crosses up through 45, and RSI is still under 68. Short is the mirror. Stop is 1.5 ATR. Target is 2.2 times the stop. If both print in one bar, the stop wins. Twelve basis points come off every trade.",
    line,
  };
}
