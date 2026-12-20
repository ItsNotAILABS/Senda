/** One login, one product. A receipt opens it once. Spending the credit does not move the cash. */

export function creditOnce(cents: number, seen: boolean): { ok: true; applied: true } | { ok: true; applied: false; reason: "replay" } | { ok: false; reason: "empty" } {
  if (!Number.isInteger(cents) || cents < 1 || cents > 1_000_000_00) return { ok: false, reason: "empty" };
  if (seen) return { ok: true, applied: false, reason: "replay" };
  return { ok: true, applied: true };
}

export function walletOf(payer: string): string {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(payer) ? payer : "";
}
