/** Public ICP ledgers. A transfer is ICRC-1 and needs an Internet Identity. This desk does not have one. */

export type IcpLedger = {
  symbol: string;
  ledger: string;
  minter: string;
  decimals: number;
  line: string;
};

export const ICP_LEDGERS: IcpLedger[] = [
  {
    symbol: "ICP",
    ledger: "ryjl3-tyaaa-aaaaa-aaaba-cai",
    minter: "",
    decimals: 8,
    line: "The ICP ledger. A transfer is icrc1_transfer. The fee is set by the ledger, not by this desk.",
  },
  {
    symbol: "ckUSDC",
    ledger: "xevnm-gaaaa-aaaar-qafnq-cai",
    minter: "sv3dd-oaaaa-aaaar-qacoa-cai",
    decimals: 6,
    line: "USDC locked on Ethereum, minted on ICP. A withdrawal goes back through the ckETH minter. It is not a Solana USDC send.",
  },
  {
    symbol: "ckUSDT",
    ledger: "cngnf-vqaaa-aaaar-qag4q-cai",
    minter: "sv3dd-oaaaa-aaaar-qacoa-cai",
    decimals: 6,
    line: "USDT locked on Ethereum, minted on ICP. Same minter as ckETH. Not a Solana send.",
  },
  {
    symbol: "ckBTC",
    ledger: "mxzaz-hqaaa-aaaar-qaada-cai",
    minter: "mqygn-kiaaa-aaaar-qaadq-cai",
    decimals: 8,
    line: "Bitcoin locked for ckBTC. The minter is not a Solana program.",
  },
  {
    symbol: "ckETH",
    ledger: "ss2fx-dyaaa-aaaar-qacoq-cai",
    minter: "sv3dd-oaaaa-aaaar-qacoa-cai",
    decimals: 18,
    line: "Ether locked for ckETH. The minter also serves ckUSDC and ckUSDT.",
  },
  {
    symbol: "ckSOL",
    ledger: "ls5lp-lqaaa-aaaar-qb5oa-cai",
    minter: "lh22c-kyaaa-aaaar-qb5nq-cai",
    decimals: 9,
    line: "SOL held on ICP. That is the other direction from a Solana send. There is no Jupiter buy of this here.",
  },
];

export function icpTransfer(): { ok: false; why: string } {
  return { ok: false, why: "An ICRC transfer needs an Internet Identity. Phantom is not that signer. Nothing was sent." };
}
