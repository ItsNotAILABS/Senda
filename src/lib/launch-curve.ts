/** Spot multiple after a fraction of supply is bought. Constant product on virtual reserves. */

export type LaunchCurve = "classic" | "balanced" | "gentle";

const MULTIPLE: Record<LaunchCurve, number> = {
  classic: 1,
  balanced: 2,
  gentle: 1.8,
};

export function virtualMultiple(curve: LaunchCurve): number {
  return MULTIPLE[curve];
}

export function openingPrice(supply: number, valuation: number): number {
  if (!(supply > 0) || !(valuation > 0)) return 0;
  return valuation / supply;
}

/** Price versus the open, after `sold` of the supply is gone. 0.5 is half. */
export function priceMultiple(curve: LaunchCurve, sold: number): number {
  if (!(sold >= 0) || sold >= 0.99) return 0;
  const left = virtualMultiple(curve) - sold;
  if (!(left > 0)) return 0;
  return (virtualMultiple(curve) / left) ** 2;
}
