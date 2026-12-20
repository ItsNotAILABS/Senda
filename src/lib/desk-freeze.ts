/** Stops Senda from opening the next signature. It does not freeze Phantom or the chain. */

const KEY = "senda.desk.freeze.v1";

export type DeskFreeze = { at: number };

export function readFreeze(): DeskFreeze | null {
  if (typeof window === "undefined") return null;
  try {
    const row = JSON.parse(window.localStorage.getItem(KEY) || "null") as DeskFreeze | null;
    return row && row.at > 0 ? row : null;
  } catch {
    return null;
  }
}

export function freezeDesk(): DeskFreeze {
  const row = { at: Date.now() };
  window.localStorage.setItem(KEY, JSON.stringify(row));
  return row;
}

export function liftFreeze() {
  window.localStorage.removeItem(KEY);
}

/** A sentence when the desk must refuse. Null when it may ask the wallet. */
export function frozenWhy(): string | null {
  if (!readFreeze()) return null;
  return "The desk is frozen. Senda will not open a signature. Phantom itself is not frozen.";
}
