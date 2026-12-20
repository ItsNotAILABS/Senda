/** Currencies a person can hold. Each mint quoted USDC on Solana. A row that does not quote is not here. */

export type FxMoney = {
  code: string;
  name: string;
  mint: string;
  decimals: number;
  issuer: string;
};

export const USDC = {
  code: "USDC",
  name: "Dollars",
  mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  decimals: 6,
  issuer: "Circle",
} as const;

/** Pesos, euros, pounds, francs. MXNB did not quote. The yen, the real, and the Australian dollar have no Solana mint that quotes. */
export const FX_HELD: FxMoney[] = [
  { code: "MXN", name: "Pesos", mint: "6zYgzrT7X2wi9a9NeMtUvUWLLmf2a8vBsbYkocYdB9wa", decimals: 9, issuer: "Real MXN" },
  { code: "EUR", name: "Euros", mint: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr", decimals: 6, issuer: "Circle EURC" },
  { code: "GBP", name: "Pounds", mint: "5H4voZhzySsVvwVYDAKku8MZGuYBC7cXaBKDPW4YHWW1", decimals: 9, issuer: "VNX" },
  { code: "CHF", name: "Francs", mint: "AhhdRu5YZdjVkKR3wbnUDaymVQL2ucjMQ63sZ3LFHsch", decimals: 9, issuer: "VNX" },
];

export function fxByCode(code: string): FxMoney | null {
  return FX_HELD.find((row) => row.code === code) ?? null;
}

export function rawOf(amount: number, decimals: number): number {
  if (!(amount > 0) || !Number.isInteger(decimals)) return 0;
  return Math.round(amount * 10 ** decimals);
}
