// Economic plane: exact SPL units. No cognitive score can create supply or authorize a transfer.
const U64 = (1n << 64n) - 1n;
const integer = (v, label) => {
  if (typeof v !== "string" || !/^(0|[1-9][0-9]{0,19})$/.test(v)) throw Error("Invalid " + label);
  const n = BigInt(v);
  if (n > U64) throw Error(label + " exceeds SPL u64");
  return n;
};
const bounded = (v, max, label) => {
  if (!Number.isSafeInteger(v) || v < 0 || v > max) throw Error("Invalid " + label);
  return v;
};
export const SENDA_POLICY = Object.freeze({
  version: 1, symbol: "SENDA", decimals: 6, supplyAtoms: "100000000000000",
  approval: "PROPOSED", mintAuthority: "REVOKE_AFTER_ISSUANCE", freezeAuthority: "NONE",
  allocations: Object.freeze([
    { id: "community", label: "Community and adoption", bps: 3500, tgeAtoms: "2000000000000", cliffMonths: 1, endMonths: 48 },
    { id: "treasury", label: "Protocol treasury", bps: 2500, tgeAtoms: "0", cliffMonths: 12, endMonths: 48 },
    { id: "liquidity", label: "Liquidity reserve", bps: 1500, tgeAtoms: "8000000000000", cliffMonths: 1, endMonths: 12 },
    { id: "team", label: "Founding team", bps: 1500, tgeAtoms: "0", cliffMonths: 12, endMonths: 48 },
    { id: "builders", label: "Builders and integrations", bps: 1000, tgeAtoms: "0", cliffMonths: 3, endMonths: 36 },
  ].map(Object.freeze)),
});
export function validatePolicy(p) {
  if (!p || p.version !== 1 || typeof p.symbol !== "string" || !/^[A-Z][A-Z0-9]{1,11}$/.test(p.symbol) ||
      p.mintAuthority !== "REVOKE_AFTER_ISSUANCE" || p.freezeAuthority !== "NONE" ||
      p.approval !== "PROPOSED" || !Array.isArray(p.allocations) || p.allocations.length < 1 || p.allocations.length > 32)
    throw Error("Invalid fixed-supply proposal");
  bounded(p.decimals, 9, "decimals");
  const supply = integer(p.supplyAtoms, "supply");
  if (supply === 0n) throw Error("Supply must be positive");
  const seen = new Set();
  let bps = 0;
  const rows = p.allocations.map(a => {
    if (!a || typeof a.id !== "string" || !/^[a-z][a-z0-9_-]{0,31}$/.test(a.id) || seen.has(a.id) ||
        typeof a.label !== "string" || !a.label.trim() || a.label.length > 100) throw Error("Invalid allocation identity");
    seen.add(a.id);
    bounded(a.bps, 10000, "allocation bps");
    if (a.bps === 0) throw Error("Empty allocation");
    bps += a.bps;
    bounded(a.cliffMonths, 120, "cliff");
    bounded(a.endMonths, 120, "end");
    if (a.endMonths < a.cliffMonths) throw Error("End precedes cliff");
    // Reject dust-producing policies rather than silently allocating a remainder.
    const numerator = supply * BigInt(a.bps);
    if (numerator % 10000n !== 0n) throw Error("Fractional atom allocation");
    const amount = numerator / 10000n;
    const initial = integer(a.tgeAtoms, "TGE");
    if (initial > amount || (a.endMonths === 0 && initial !== amount)) throw Error("Invalid TGE allocation");
    return { ...a, amount, initial };
  });
  if (bps !== 10000) throw Error("Allocation must equal 100%");
  return { supply, rows };
}
export function unlockSchedule(p, month) {
  bounded(month, 1200, "elapsed months");
  const { supply, rows } = validatePolicy(p);
  const allocations = rows.map(({amount, initial, ...a}) => {
    // Monthly linear release, with catch-up at cliff. TGE is a separate tranche.
    const unlocked = month === 0 || month < a.cliffMonths ? initial :
      month >= a.endMonths ? amount :
      initial + (amount - initial) * BigInt(month) / BigInt(a.endMonths);
    return { id: a.id, label: a.label, bps: a.bps, cliffMonths: a.cliffMonths,
      endMonths: a.endMonths, amountAtoms: String(amount), unlockedAtoms: String(unlocked),
      lockedAtoms: String(amount - unlocked) };
  });
  const unlocked = allocations.reduce((sum, a) => sum + BigInt(a.unlockedAtoms), 0n);
  return { month, supplyAtoms: String(supply), unlockedAtoms: String(unlocked),
    lockedAtoms: String(supply - unlocked), allocations, state: "PLANNED_UNLOCK_NOT_CIRCULATION" };
}
export function formatAtoms(atoms, decimals) {
  const n = integer(atoms, "amount");
  bounded(decimals, 9, "decimals");
  const divisor = 10n ** BigInt(decimals);
  const fraction = (n % divisor).toString().padStart(decimals, "0").replace(/0+$/, "");
  return (n / divisor).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? "." + fraction : "");
}
