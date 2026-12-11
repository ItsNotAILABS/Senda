/** The first signature places the order. The wallet is not asked again. */

export type OrderKind = "market" | "twap" | "limit" | "stop";

export type ContractRule = {
  kind: OrderKind;
  /** wallet: the first signature is this wallet. Nothing on this list asks a second time. */
  signer: "wallet";
};

export const CONTRACTS: ContractRule[] = [
  { kind: "market", signer: "wallet" },
  { kind: "limit", signer: "wallet" },
  { kind: "stop", signer: "wallet" },
  { kind: "twap", signer: "wallet" },
];

export type TwapContract = {
  id: string;
  kind: "twap";
  owner: string;
  mint: string;
  symbol: string;
  side: "buy" | "sell";
  sliceUsd: number;
  left: number;
  everyMs: number;
  nextAt: number;
  openedBy: string;
};

const KEY = "senda.twap.contract.v1";

export function ruleFor(kind: OrderKind): ContractRule {
  return CONTRACTS.find((row) => row.kind === kind) || CONTRACTS[0];
}

/** A TWAP does not ask the wallet for the next slice. Jupiter runs it. */
export function canContinue(_row: TwapContract, _now = Date.now()): boolean {
  return false;
}

export function readContracts(): TwapContract[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) || "[]") as TwapContract[];
    return Array.isArray(rows) ? rows.filter((row) => row && row.kind === "twap" && row.left > 0) : [];
  } catch {
    return [];
  }
}

export function writeContracts(rows: TwapContract[]) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(rows.filter((row) => row.left > 0).slice(0, 12)));
}
