/** How long a call took. The book reads this. A call that was not made is not a line. */

export type Pace = { name: string; ms: number; at: number };

const KEY = "senda.pace.v1";

export function notePace(name: string, ms: number): void {
  if (typeof window === "undefined" || !(ms >= 0)) return;
  try {
    const prev = listPace().filter((row) => row.name !== name);
    const next = [{ name, ms: Math.round(ms), at: Date.now() }, ...prev].slice(0, 12);
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* the call still finished */
  }
}

export function listPace(): Pace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) || "[]") as Pace[];
    return Array.isArray(raw) ? raw.filter((row) => row && typeof row.name === "string" && row.ms >= 0) : [];
  } catch {
    return [];
  }
}
