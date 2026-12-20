/** Keys for one wallet. The secret stays on this phone. The server keeps the hash. */

const LEGACY = "senda.harness.token";
const BOUND = "senda.harness.bound";
const RING = "senda.keys.v1";

export type KeptKey = { id: string; name: string; token: string; prefix: string };

function key(owner: string): string {
  return owner ? `${LEGACY}:${owner}` : LEGACY;
}

function ringKey(owner: string): string {
  return owner ? `${RING}:${owner}` : RING;
}

export function readKeys(owner: string): KeptKey[] {
  if (typeof window === "undefined" || !owner) return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(ringKey(owner)) || "[]") as KeptKey[];
    const rows = Array.isArray(raw) ? raw.filter((row) => row && row.token.startsWith("snd_")) : [];
    const legacy = readHarnessToken(owner);
    if (legacy && !rows.some((row) => row.token === legacy)) {
      rows.unshift({ id: "", name: "Agent", token: legacy, prefix: legacy.slice(0, 12) });
    }
    return rows;
  } catch {
    return [];
  }
}

export function writeKey(owner: string, row: KeptKey) {
  if (typeof window === "undefined" || !owner || !row.token) return;
  const next = [row, ...readKeys(owner).filter((item) => item.id !== row.id && item.token !== row.token)].slice(0, 8);
  window.localStorage.setItem(ringKey(owner), JSON.stringify(next));
  writeHarnessToken(owner, row.token);
}

export function dropKey(owner: string, id: string) {
  if (typeof window === "undefined" || !owner) return;
  const next = readKeys(owner).filter((row) => row.id !== id);
  window.localStorage.setItem(ringKey(owner), JSON.stringify(next));
  writeHarnessToken(owner, next[0]?.token || "");
}

export function readHarnessToken(owner: string): string {
  if (typeof window === "undefined") return "";
  try {
    if (!owner) return window.localStorage.getItem(LEGACY) || "";
    const own = window.localStorage.getItem(key(owner)) || "";
    if (own) return own;
    const bound = window.localStorage.getItem(BOUND) || "";
    const legacy = window.localStorage.getItem(LEGACY) || "";
    if (legacy && !bound) {
      window.localStorage.setItem(key(owner), legacy);
      window.localStorage.setItem(BOUND, owner);
      window.localStorage.removeItem(LEGACY);
      return legacy;
    }
    return "";
  } catch {
    return "";
  }
}

export function writeHarnessToken(owner: string, token: string) {
  if (typeof window === "undefined") return;
  if (!token) {
    window.localStorage.removeItem(key(owner));
    return;
  }
  window.localStorage.setItem(key(owner), token);
  if (owner) window.localStorage.setItem(BOUND, owner);
}
