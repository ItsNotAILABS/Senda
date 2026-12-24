/** One signed grant. Any system asks this before it uses a subject. */

export const GRANT_CAP = 5;
export const CAP_CEILING = 25;

const SCOPE = /^[a-z][a-z0-9-]{0,24}$/;
const SUBJECT = /^[A-Za-z0-9_.:-]{2,80}$/;
const MOVE = new Set(["send", "trade", "usdc"]);

export type StoredGrant = {
  scope: string;
  subject: string;
  capUsd: number;
  spentUsd: number;
  owner: string;
  signature: string;
  revoked: boolean;
};

export function grantMemo(subject: string, cap = GRANT_CAP, scope = "move"): string {
  return `SENDA GRANT v1 ${scope} ${subject} ${cap.toFixed(2)}`;
}

export function parseGrant(text: string): { scope: string; subject: string; capUsd: number } | null {
  const next = text.match(/SENDA GRANT v1 ([a-z][a-z0-9-]{0,24}) ([A-Za-z0-9_.:-]{2,80}) (\d+\.\d{2})/);
  if (next) {
    const capUsd = Number(next[3]);
    if (!SCOPE.test(next[1]) || !SUBJECT.test(next[2]) || !(capUsd >= 0.01) || capUsd > CAP_CEILING) return null;
    return { scope: next[1], subject: next[2], capUsd };
  }
  const old = text.match(/SENDA GRANT ([1-9A-HJ-NP-Za-km-z]{32,44}) (\d+\.\d{2})/);
  if (!old) return null;
  const capUsd = Number(old[2]);
  if (!(capUsd >= 0.01) || capUsd > CAP_CEILING) return null;
  return { scope: "move", subject: old[1], capUsd };
}

export function revokeMemo(signature: string): string {
  return `SENDA REVOKE v1 ${signature}`;
}

export function parseRevoke(text: string): string | null {
  const match = text.match(/SENDA REVOKE v1 ([1-9A-HJ-NP-Za-km-z]{80,90}|[0-9a-f]{64})/);
  return match?.[1] ?? null;
}

export function scopeCovers(held: string, asked: string): boolean {
  if (held === asked) return true;
  if (held === "all") return true;
  return held === "move" && MOVE.has(asked);
}

export function askGrant(
  rows: StoredGrant[],
  ask: { subject: string; scope: string; usd: number },
): { ok: true; leftUsd: number; signature: string } | { ok: false; why: string } {
  if (!SCOPE.test(ask.scope)) return { ok: false, why: "That is not a grant scope. Nothing was allowed." };
  const usd = Math.round(ask.usd * 100) / 100;
  if (!(usd >= 0)) return { ok: false, why: "That is not a dollar amount. Nothing was allowed." };
  const open = rows.filter((row) => row.subject === ask.subject && !row.revoked && scopeCovers(row.scope, ask.scope));
  open.sort((a, b) => Number(b.scope === ask.scope) - Number(a.scope === ask.scope));
  const row = open.find((item) => item.capUsd - item.spentUsd + 1e-9 >= usd);
  if (!row) {
    if (open.length === 0) return { ok: false, why: "This subject has no signed grant for that. Nothing was allowed." };
    const left = Math.max(0, ...open.map((item) => item.capUsd - item.spentUsd));
    return { ok: false, why: `$${usd.toFixed(2)} is over the $${left.toFixed(2)} left on the grant. Nothing was allowed.` };
  }
  const left = Math.round((row.capUsd - row.spentUsd - usd) * 100) / 100;
  return { ok: true, leftUsd: left, signature: row.signature };
}

export function spendGrant(
  rows: StoredGrant[],
  ask: { subject: string; scope: string; usd: number },
): { ok: true; rows: StoredGrant[]; leftUsd: number; signature: string } | { ok: false; why: string } {
  const gate = askGrant(rows, ask);
  if (!gate.ok) return gate;
  const usd = Math.round(ask.usd * 100) / 100;
  return {
    ok: true,
    leftUsd: gate.leftUsd,
    signature: gate.signature,
    rows: rows.map((row) => row.signature === gate.signature ? { ...row, spentUsd: Math.round((row.spentUsd + usd) * 100) / 100 } : row),
  };
}
