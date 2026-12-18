/** Jupiter DCA V2 rules, priced here. This does not open their vault and does not sign. */

export type DcaStrategy = "time" | "band";

export type DcaPlan = {
  strategy: DcaStrategy;
  rounds: number;
  everySeconds: number;
  perRound: number;
  lastRound: number;
  minUsd: number | null;
  maxUsd: number | null;
};

export function dcaPlan(input: {
  usd: number;
  rounds: number;
  everyDays: number;
  strategy: DcaStrategy;
  minUsd?: number | null;
  maxUsd?: number | null;
}): DcaPlan {
  if (!Number.isInteger(input.rounds) || input.rounds < 2 || input.rounds > 52) {
    throw new Error("A DCA is 2 to 52 rounds. Nothing was opened.");
  }
  if (!Number.isInteger(input.everyDays) || input.everyDays < 1 || input.everyDays > 365) {
    throw new Error("Each round waits 1 to 365 days. Nothing was opened.");
  }
  const usd = Math.round(input.usd * 100) / 100;
  if (!(usd >= 20)) throw new Error("Two rounds at Jupiter's $10 minimum need at least $20. Nothing was opened.");
  const per = Math.floor((usd / input.rounds) * 100) / 100;
  if (per < 10) throw new Error("Each round has to be at least $10. Use fewer rounds. Nothing was opened.");
  const spent = Math.round(per * (input.rounds - 1) * 100) / 100;
  const last = Math.round((usd - spent) * 100) / 100;
  if (last < 10) throw new Error("The last round would be under $10. Nothing was opened.");
  let minUsd: number | null = null;
  let maxUsd: number | null = null;
  if (input.strategy === "band") {
    minUsd = input.minUsd ?? null;
    maxUsd = input.maxUsd ?? null;
    if (minUsd == null || maxUsd == null || !(minUsd > 0) || !(maxUsd > minUsd)) {
      throw new Error("A price band needs a low and a high, with the high above the low. Nothing was opened.");
    }
  }
  return { strategy: input.strategy, rounds: input.rounds, everySeconds: input.everyDays * 86400, perRound: per, lastRound: last, minUsd, maxUsd };
}
