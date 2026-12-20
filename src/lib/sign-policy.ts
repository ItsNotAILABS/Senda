/** v2 server-signing policy. The client cannot raise these ceilings. Nothing here signs. */

export const DEVNET_USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const SEND_CEILING = 5;
export const DAY_CEILING = 25;

export type SignPolicy = {
  version: 2;
  armed: boolean;
  network: "devnet";
  mint: string;
  maxUsd: number;
  dayUsd: number;
  spentUsd: number;
  day: string;
};

export function policyDay(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function defaultPolicy(now = Date.now()): SignPolicy {
  return {
    version: 2,
    armed: true,
    network: "devnet",
    mint: DEVNET_USDC,
    maxUsd: 1,
    dayUsd: 5,
    spentUsd: 0,
    day: policyDay(now),
  };
}

export function admit(
  policy: SignPolicy,
  usd: number,
  now = Date.now(),
): { ok: true; next: SignPolicy; leftUsd: number } | { ok: false; why: string } {
  if (policy.version !== 2) return { ok: false, why: "This is not the v2 policy. Nothing was signed." };
  if (!policy.armed) return { ok: false, why: "Server signing is not armed. Nothing was signed." };
  if (policy.network !== "devnet") return { ok: false, why: "This policy is not devnet. Nothing was signed." };
  if (policy.mint !== DEVNET_USDC) return { ok: false, why: "This policy is not devnet USDC. Nothing was signed." };
  const amount = Math.round(usd * 100) / 100;
  if (!(amount >= 0.01)) return { ok: false, why: "That is not a dollar amount. Nothing was signed." };
  const maxUsd = Math.min(SEND_CEILING, policy.maxUsd);
  const dayUsd = Math.min(DAY_CEILING, policy.dayUsd);
  if (!(maxUsd >= 0.01) || !(dayUsd >= 0.01)) return { ok: false, why: "The policy cap is not set. Nothing was signed." };
  if (amount > maxUsd) return { ok: false, why: `$${amount.toFixed(2)} is over the $${maxUsd.toFixed(2)} send cap. Nothing was signed.` };
  const day = policyDay(now);
  const spent = policy.day === day ? policy.spentUsd : 0;
  if (spent + amount > dayUsd + 1e-9) {
    return { ok: false, why: `$${spent.toFixed(2)} is already signed today. $${amount.toFixed(2)} would pass the $${dayUsd.toFixed(2)} day cap. Nothing was signed.` };
  }
  const spentUsd = Math.round((spent + amount) * 100) / 100;
  return {
    ok: true,
    leftUsd: Math.round((dayUsd - spentUsd) * 100) / 100,
    next: { ...policy, maxUsd, dayUsd, mint: DEVNET_USDC, network: "devnet", day, spentUsd },
  };
}
