/** Risk the model cannot edit. Paper is the lane until the person arms live. */

import { drawdown } from "./agent-risk.ts";
import { listPaperFills } from "./paper-book.ts";

export const LIVE_ORDER = 25;
export const LIVE_DAY = 100;
export const DRAWDOWN_STOP = 0.15;
export const PAPER_TO_LIVE = 5;

const LIVE_KEY = "senda.agent.live.armed";
const HELD_KEY = "senda.agent.house.held";
const SPENT_KEY = "senda.agent.spent.v1";
const BOOK_KEY = "senda.agent.book.v1";

export type CageAct = "trade" | "send" | "withdraw" | "watch";

export type CageAsk = {
  act: CageAct;
  usd: number;
  paused: boolean;
  armedLive: boolean;
  paperFills: number;
  spentToday: number;
  drawdown: number;
  side?: "buy" | "sell" | "send";
};

export type CageVerdict =
  | { ok: true; usd: number; lane: "paper" | "live"; line: string }
  | { ok: false; line: string };

export function cage(ask: CageAsk): CageVerdict {
  if (ask.paused) return { ok: false, line: "The house is paused. Nothing moves." };
  if (ask.act === "withdraw") return { ok: false, line: "An agent can trade and can pay inside the cap. It cannot withdraw." };
  if (ask.act === "watch") return { ok: true, usd: 0, lane: "paper", line: "Watch only. No money moved." };
  if (!(ask.usd > 0) || !Number.isFinite(ask.usd)) return { ok: false, line: "No size. Nothing moves." };
  if (ask.act === "trade" && ask.side !== "sell" && ask.drawdown > DRAWDOWN_STOP) {
    return {
      ok: false,
      line: `New buys are stopped. The book is ${(ask.drawdown * 100).toFixed(1)}% off its peak. The model cannot lift this.`,
    };
  }
  const graduated = ask.paperFills >= PAPER_TO_LIVE && ask.armedLive;
  if (!graduated) {
    const why =
      ask.paperFills < PAPER_TO_LIVE
        ? `${ask.paperFills} of ${PAPER_TO_LIVE} paper fills are on the tape.`
        : "The paper tape is long enough. Live is not armed. The model cannot arm it.";
    return {
      ok: true,
      usd: Math.min(5000, Math.round(ask.usd * 100) / 100),
      lane: "paper",
      line: `Paper only. ${why} Nothing was signed.`,
    };
  }
  const room = Math.max(0, LIVE_DAY - Math.max(0, ask.spentToday));
  const usd = Math.round(Math.min(ask.usd, LIVE_ORDER, room) * 100) / 100;
  if (!(usd >= 1)) return { ok: false, line: `The $${LIVE_DAY} day cap is used. Nothing was signed.` };
  const cut = usd + 0.001 < ask.usd ? ` Cut from $${ask.usd.toFixed(2)} to $${usd.toFixed(2)}.` : "";
  return {
    ok: true,
    usd,
    lane: "live",
    line: `Live. $${usd.toFixed(2)} is inside the $${LIVE_ORDER} order and the $${LIVE_DAY} day.${cut} Withdraw stays locked.`,
  };
}

function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function houseHeld(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(HELD_KEY) === "1";
}

export function holdHouse(on: boolean) {
  if (typeof window === "undefined") return;
  if (on) window.localStorage.setItem(HELD_KEY, "1");
  else window.localStorage.removeItem(HELD_KEY);
}

export function liveArmed(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(LIVE_KEY) === "1";
}

export function paperFillCount(): number {
  return listPaperFills().length;
}

export function armLive(): { ok: boolean; line: string } {
  if (houseHeld()) return { ok: false, line: "The house is paused. Arm it after you resume." };
  const n = paperFillCount();
  if (n < PAPER_TO_LIVE) {
    return { ok: false, line: `${n} of ${PAPER_TO_LIVE} paper fills. Live stays locked.` };
  }
  if (typeof window !== "undefined") window.localStorage.setItem(LIVE_KEY, "1");
  return { ok: true, line: "Live is armed. An order still stops at $25, and a day still stops at $100. Withdraw stays locked." };
}

export function disarmLive() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LIVE_KEY);
}

export function spentToday(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = JSON.parse(window.localStorage.getItem(SPENT_KEY) || "{}") as { day?: string; usd?: number };
    if (raw.day !== dayKey()) return 0;
    return Number(raw.usd) > 0 ? Number(raw.usd) : 0;
  } catch {
    return 0;
  }
}

export function noteSpent(usd: number) {
  if (typeof window === "undefined" || !(usd > 0)) return;
  const next = Math.round((spentToday() + usd) * 100) / 100;
  window.localStorage.setItem(SPENT_KEY, JSON.stringify({ day: dayKey(), usd: next }));
}

export function bookDrawdown(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = JSON.parse(window.localStorage.getItem(BOOK_KEY) || "[]") as unknown;
    const series = Array.isArray(raw) ? raw.filter((n): n is number => typeof n === "number" && n > 0) : [];
    return drawdown(series);
  } catch {
    return 0;
  }
}

export function judgeMove(ask: { act: CageAct; usd: number; side?: CageAsk["side"] }): CageVerdict {
  return cage({
    act: ask.act,
    usd: ask.usd,
    side: ask.side,
    paused: houseHeld(),
    armedLive: liveArmed(),
    paperFills: paperFillCount(),
    spentToday: spentToday(),
    drawdown: bookDrawdown(),
  });
}
