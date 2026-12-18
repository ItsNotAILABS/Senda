/** Optional landing priority. Off is the cheap confirm. On is faster, and Senda keeps a slice of that extra only. */

const KEY = "senda.priority.v1";

export type PriorityId = "off" | "on";

/** Quiet priority. With the 5,000 lamport base fee the confirm is 0.000045 SOL. */
export const PRIORITY_OFF = 40_000;
/** What the chain gets when priority is on. About Phantom's priority, a bit higher so it lands. */
export const PRIORITY_ON = 120_000;
/** Senda's slice of the On confirm. Not a percent of the trade. */
export const SENDA_PRIORITY = 40_000;
const BASE_FEE = 5_000;

export type PriorityPlan = {
  id: PriorityId;
  chain: number;
  senda: number;
  sol: string;
};

function solOf(lamports: number): string {
  return (lamports / 1e9).toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

export function priorityId(): PriorityId {
  if (typeof window === "undefined") return "off";
  try {
    return window.localStorage.getItem(KEY) === "on" ? "on" : "off";
  } catch {
    return "off";
  }
}

export function setPriorityId(id: PriorityId) {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event("senda-priority"));
}

export function priorityPlan(id: PriorityId = priorityId()): PriorityPlan {
  if (id === "on") {
    return { id, chain: PRIORITY_ON, senda: SENDA_PRIORITY, sol: solOf(BASE_FEE + PRIORITY_ON + SENDA_PRIORITY) };
  }
  return { id: "off", chain: PRIORITY_OFF, senda: 0, sol: solOf(BASE_FEE + PRIORITY_OFF) };
}
