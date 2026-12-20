/** Surplus above the rent floor the chain just returned. Never a hardcoded rent. */

export function excessLamports(lamports: number, floor: number): number {
  if (!Number.isSafeInteger(lamports) || !Number.isSafeInteger(floor) || floor < 0) return 0;
  if (lamports <= floor) return 0;
  return lamports - floor;
}
