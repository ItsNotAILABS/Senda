/** The same rule as chain/python/senda/orders.py. The wallet is asked once. */

export type StandingKind = "market" | "limit" | "stop" | "twap" | "stock";

const WHY: Record<StandingKind, string> = {
  market: "A market order is the signature. It fills now. The wallet is not asked again.",
  limit: "A limit rests at Jupiter after the one signature. Jupiter fills it. The wallet is not asked again.",
  stop: "A stop rests at Jupiter after the one signature. Jupiter fills it. The wallet is not asked again.",
  twap: "A TWAP is one signature. Jupiter runs the slices. The wallet is not asked again.",
  stock: "A stock uses that same signature. The wallet is not asked again.",
};

export function secondSignature(kind: StandingKind): { ask: false; why: string } {
  return { ask: false, why: WHY[kind] };
}
