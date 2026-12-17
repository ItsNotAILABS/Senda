export interface Allocation {
  readonly id: string; readonly label: string; readonly bps: number;
  readonly tgeAtoms: string; readonly cliffMonths: number; readonly endMonths: number;
}
export interface TokenPolicy {
  readonly version: 1; readonly symbol: string; readonly decimals: number;
  readonly supplyAtoms: string; readonly approval: "PROPOSED";
  readonly mintAuthority: "REVOKE_AFTER_ISSUANCE"; readonly freezeAuthority: "NONE";
  readonly allocations: readonly Allocation[];
}
export const SENDA_POLICY: TokenPolicy;
export function validatePolicy(p: TokenPolicy): { supply: bigint; rows: (Allocation & {amount: bigint; initial: bigint})[] };
export function unlockSchedule(p: TokenPolicy, month: number): {
  month: number; supplyAtoms: string; unlockedAtoms: string; lockedAtoms: string;
  state: "PLANNED_UNLOCK_NOT_CIRCULATION";
  allocations: {id: string; label: string; bps: number; cliffMonths: number; endMonths: number;
    amountAtoms: string; unlockedAtoms: string; lockedAtoms: string}[];
};
export function formatAtoms(atoms: string, decimals: number): string;
