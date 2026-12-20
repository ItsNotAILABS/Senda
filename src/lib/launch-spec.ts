/** Four ways a coin leaves this desk. The curve ones can vest on Raydium. The pool one cannot. */

export const LAUNCH_MODES = [
  {
    id: "solo",
    name: "Solo",
    curve: true,
    seed: false,
    lock: "raydium",
    line: "One signature opens the SOL curve. A buy now is optional.",
    spec: "Raydium LaunchLab. Quote is SOL. Jupiter, Ultra, Raydium, and DFlow are still asked on a later buy. The wallet signs the quote that returns the most.",
  },
  {
    id: "sol",
    name: "SOL pair",
    curve: true,
    seed: true,
    lock: "raydium",
    line: "The same curve. The SOL buy is inside the launch signature.",
    spec: "The first buy is not a second transaction. Lockup, if you set days, is the Raydium cliff and the Raydium unlock on the creator share.",
  },
  {
    id: "usdc",
    name: "USDC pair",
    curve: false,
    seed: true,
    lock: "record",
    line: "A mint, then a Raydium USDC pool you fund.",
    spec: "The pool is the market. A lockup here is written on this desk only. Raydium does not vest those pool tokens.",
  },
  {
    id: "fund",
    name: "Fund",
    curve: true,
    seed: false,
    lock: "raydium",
    line: "No seed. The curve opens with none of your capital in it.",
    spec: "Trading fees sit in the Raydium creator fee vault. Claim pays them to the wallet that launched. They do not move themselves into the treasury program.",
  },
] as const;

export type LaunchModeId = (typeof LAUNCH_MODES)[number]["id"];

export const LOCK_DAYS = [0, 1, 7, 30] as const;

export function lockSeconds(days: number): number {
  if (!LOCK_DAYS.includes(days as (typeof LOCK_DAYS)[number])) return 0;
  return days * 86_400;
}
