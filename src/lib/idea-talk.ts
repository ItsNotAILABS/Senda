/** A note under an idea. Same phone as the vow. No follow graph. */

export type Talk = {
  id: string;
  vowId: string;
  who: "you" | "agent";
  text: string;
  at: number;
};

const KEY = "senda.idea.talk.v1";

export function listTalks(vowId?: string): Talk[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as Talk[];
    const rows = Array.isArray(raw) ? raw.filter((row) => row && row.vowId && row.text) : [];
    return vowId ? rows.filter((row) => row.vowId === vowId) : rows;
  } catch {
    return [];
  }
}

export function addTalk(vowId: string, text: string, who: Talk["who"] = "you"): Talk | null {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!vowId || clean.length < 2) return null;
  const next: Talk = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, vowId, who, text: clean.slice(0, 280), at: Date.now() };
  if (typeof window === "undefined") return next;
  const rows = [next, ...listTalks()].slice(0, 200);
  localStorage.setItem(KEY, JSON.stringify(rows));
  return next;
}
