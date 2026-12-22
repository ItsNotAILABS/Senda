/** One door for a game. Launch, the harbor, and an agent all use it. */

export type GamePrice = "free" | "once" | "sub";

export function gameHref(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return null;
    return url.toString().slice(0, 400);
  } catch {
    return null;
  }
}

export function gamePrice(kind: unknown, usdRaw: unknown): { price: GamePrice; usd: number } {
  const price: GamePrice = kind === "once" || kind === "sub" ? kind : "free";
  if (price === "free") return { price, usd: 0 };
  const usd = Math.round((Number(usdRaw) || 0) * 100) / 100;
  if (!(usd >= 0.5) || usd > 500) throw new Error("The price is between $0.50 and $500.");
  return { price, usd };
}
