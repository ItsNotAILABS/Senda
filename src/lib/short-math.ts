/** A short loses when the mark rises. Maintenance is half the margin the book requires at its max leverage. */

export type ShortTerms = {
  leverage: number;
  notional: number;
  liq: number | null;
  roomPct: number | null;
  /** Positive: shorts are paid this much over eight hours. Negative: shorts pay it. */
  funding8h: number | null;
};

export function maintenanceRate(maxLeverage: number): number {
  return 1 / (2 * Math.max(1, maxLeverage));
}

export function shortLiquidation(mark: number, leverage: number, maxLeverage: number): number | null {
  if (!(mark > 0) || !(leverage >= 1)) return null;
  const liq = mark * (1 + 1 / leverage - maintenanceRate(Math.max(leverage, maxLeverage)));
  return liq > mark ? liq : null;
}

export function shortTerms(input: {
  mark: number;
  margin: number;
  leverage: number;
  maxLeverage: number;
  fundingHourly: number | null;
}): ShortTerms {
  const cap = Math.max(1, input.maxLeverage);
  const leverage = Math.min(cap, Math.max(1, Math.round(input.leverage)));
  const notional = input.margin > 0 ? input.margin * leverage : 0;
  const liq = shortLiquidation(input.mark, leverage, cap);
  const roomPct = liq && input.mark > 0 ? ((liq - input.mark) / input.mark) * 100 : null;
  const funding8h = input.fundingHourly != null && Number.isFinite(input.fundingHourly) && notional > 0
    ? notional * input.fundingHourly * 8
    : null;
  return { leverage, notional, liq, roomPct, funding8h };
}
