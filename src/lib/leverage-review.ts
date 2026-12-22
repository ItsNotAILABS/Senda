/** Review binding only. Pricing and financial admission stay on Jupiter and the Python server. */
export type LeverageIntent = {
  owner: string;
  asset: "SOL" | "ETH" | "BTC";
  side: "long" | "short";
  collateral: number;
  leverage: number;
};

export type LeverageQuote = {
  entry: number;
  liq: number;
  sizeUsd: number;
  collateralUsd: number;
  feeUsd: number;
  leverage: number;
  liquidationDistancePct: number;
  reviewWindowMs: number;
  side: LeverageIntent["side"];
};

export type LeverageReview = LeverageQuote & {
  tx: string;
  intent: LeverageIntent;
  expiresAt: number;
};

export function bindLeverageReview(result: { tx: string; quote: LeverageQuote }, intent: LeverageIntent, startedAt: number): LeverageReview {
  const { tx, quote } = result;
  if (!Number.isFinite(startedAt) || !Number.isFinite(quote.reviewWindowMs) || quote.reviewWindowMs <= 0 || quote.reviewWindowMs > 30_000) {
    throw new Error("Jupiter review window is unavailable. Request a new quote.");
  }
  return { ...quote, tx, intent: { ...intent }, expiresAt: startedAt + quote.reviewWindowMs };
}

export function leverageReviewError(review: LeverageReview, current: LeverageIntent, cap: number, now: number): string | null {
  const expected = review.intent;
  if (!Number.isFinite(now) || !Number.isFinite(review.expiresAt) || now >= review.expiresAt) return "Quote expired. Review again before signing.";
  if (expected.owner !== current.owner || expected.asset !== current.asset || expected.side !== current.side ||
      expected.collateral !== current.collateral || expected.leverage !== current.leverage) return "Wallet or order inputs changed. Review again.";
  if (!Number.isFinite(cap) || expected.collateral > cap) return "This collateral is above your current spend cap. Review again.";
  return null;
}

export function assertLeverageSigner(owner: string, requiredWallets: readonly string[], activeWallet?: string): void {
  if (!owner || !requiredWallets.includes(owner) || (activeWallet && owner !== activeWallet)) {
    throw new Error("This transaction does not match the reviewed wallet. Nothing was signed.");
  }
}
