/** A Raydium CPMM pool. The wallet signs it. After it lands, Jupiter can quote the coin. */

import { sendVersioned } from "@/lib/phantom";

const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const WSOL = "So11111111111111111111111111111111111111112";

export async function openPool(input: {
  owner: string;
  mint: string;
  quote: "usdc" | "sol";
  tokenRaw: string;
  quoteRaw: string;
}): Promise<{ signature: string; poolId: string }> {
  if (!/^[1-9]\d+$/.test(input.tokenRaw) || !/^[1-9]\d+$/.test(input.quoteRaw)) {
    throw new Error("The seed amounts are not whole token units. The pool was not opened.");
  }
  const { Connection, PublicKey } = await import("@solana/web3.js");
  const sdk = await import("@raydium-io/raydium-sdk-v2");
  const { default: BN } = await import("bn.js");
  const connection = new Connection("https://solana-rpc.publicnode.com", "confirmed");
  const raydium = await sdk.Raydium.load({
    connection,
    owner: new PublicKey(input.owner),
    cluster: "mainnet",
    disableFeatureCheck: true,
    disableLoadToken: true,
  });
  const configs = await raydium.api.getCpmmConfigs();
  const feeConfig = configs.find((row) => row.index === 0) ?? configs[0];
  if (!feeConfig) throw new Error("Raydium did not return a fee tier. The pool was not opened.");
  const quoteMint = input.quote === "usdc" ? USDC : WSOL;
  const built = await raydium.cpmm.createPool({
    programId: sdk.CREATE_CPMM_POOL_PROGRAM,
    poolFeeAccount: sdk.CREATE_CPMM_POOL_FEE_ACC,
    mintA: { address: input.mint, decimals: 6, programId: TOKEN },
    mintB: { address: quoteMint, decimals: input.quote === "usdc" ? 6 : 9, programId: TOKEN },
    mintAAmount: new BN(input.tokenRaw),
    mintBAmount: new BN(input.quoteRaw),
    startTime: new BN(0),
    feeConfig,
    associatedOnly: false,
    ownerInfo: { useSOLBalance: true },
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 600_000, microLamports: 100_000 },
  });
  const signature = await sendVersioned(built.transaction);
  const poolId = built.extInfo.address.poolId.toBase58();
  return { signature, poolId };
}
