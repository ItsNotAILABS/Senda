/** Laws the desk runs. A document may quote these. It does not get its own copy. */

export const CAP_DEFAULT = 100;
export const CAP_MAX = 5_000;
export const CAP_FLOOR = 1;
/** The agent will not set the cap below this. Storage still floors at CAP_FLOOR. */
export const CAP_SET_MIN = 25;
export const SIGN_MIN_USD = 1;

export const BOOK_DISCOUNT = 0.02;
export const BOOK_NOISE = 0.005;
export const BOOK_BROKEN = 0.15;
export const BOOK_MIN_POOL = 2_000;
export const BOOK_KNIFE = -0.08;

export const PULLBACK_FAST = 20;
export const PULLBACK_SLOW = 50;
export const PULLBACK_RSI = 45;
export const PULLBACK_RSI_SHORT = 55;
export const PULLBACK_RSI_CEIL = 68;
export const PULLBACK_RSI_FLOOR = 32;
export const PULLBACK_STOP_ATR = 1.5;
export const PULLBACK_TARGET_ATR = 3.3;
export const PULLBACK_COST = 0.0012;
export const PULLBACK_MIN_BARS = 60;
export const PULLBACK_MIN_TRADES = 8;

export const HARNESS_THIN_WARN = 0.02;
export const HARNESS_THIN_REFUSE = 0.05;
export const HARNESS_MAX_IMPACT = 0.01;
/** A quote lane above this impact is dropped. A queue still refuses at HARNESS_MAX_IMPACT. */
export const HARNESS_QUOTE_IMPACT = 0.05;

/** Day move in percent points, the same unit Jupiter's 24h change uses. */
export const PLAN_DIP_PCT = -2;
export const PLAN_MOMENTUM_LO = 2;
export const PLAN_MOMENTUM_HI = 12;

/** Senda takes nothing from a Make payment. The address on the listing receives the price. */
export const MAKE_CUT = 0;

export function pocketName(raw: string): { ok: true; name: string } | { ok: false; line: string } {
  const name = raw.trim().replace(/\s+/g, " ").slice(0, 32);
  if (name.length < 2) return { ok: false, line: "Name the pocket." };
  if (!/^[A-Za-z0-9][A-Za-z0-9 '.-]*$/.test(name)) return { ok: false, line: "That pocket name is not usable." };
  return { ok: true, name };
}

/** A pocket open the person actually asked for. Null when the sentence is not that. */
export function pocketAsk(text: string): { name: string } | null {
  if (!/\bpocket\b/i.test(text) || !/\b(open|make|create|start|new)\b/i.test(text)) return null;
  const named = text.match(/\bpocket\b(?:\s+(?:called|named|for))?\s+([A-Za-z0-9][A-Za-z0-9 '.-]{0,40})/i);
  const raw = named?.[1]?.replace(/\b(and|then|in|with|using|usd|usdc|please)\b.*$/i, "").trim() ?? "";
  const title = pocketName(raw);
  return title.ok ? { name: title.name } : null;
}

/** A sample under eight closed trades, or with no edge after cost, is not a trade. */
export function sampleTradable(trades: number, expectancyR: number): boolean {
  return trades >= PULLBACK_MIN_TRADES && expectancyR > 0;
}

/** The payer sends the price. The cut stays zero. */
export function makeTake(usd: number): { pay: number; cut: number } | { error: string } {
  const pay = Math.round(usd * 100) / 100;
  if (!(pay > 0)) return { error: "Set a price." };
  return { pay, cut: MAKE_CUT };
}
