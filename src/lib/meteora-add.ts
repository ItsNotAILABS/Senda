/** A Meteora DLMM position. Phantom signs it. The position key is created here and signs once. */

import { broadcastSigned, requirePhantom } from "@/lib/phantom";

const RPC = "https://solana-rpc.publicnode.com";

type Side = { decimals: number; usd: boolean };

/** A side marked usd is that many dollars of the token. Otherwise it is that many dollars of SOL. */
export async function addMeteora(input: {
  owner: string;
  pool: string;
  usd: number;
  x: Side;
  y: Side;
  solPrice: number;
  quote?: "x" | "y";
  strategy?: "spot" | "curve" | "bidask";
}): Promise<{ signature: string; position: string }> {
  if (!(input.usd >= 5)) throw new Error("Add at least $5 of each side.");
  const { Connection, Keypair, PublicKey } = await import("@solana/web3.js");
  const dlmmName = "@meteora-ag/dlmm";
  const anchorName = "@coral-xyz/anchor";
  const { default: DLMM, StrategyType } = await import(/* @vite-ignore */ dlmmName);
  const { BN } = await import(/* @vite-ignore */ anchorName);
  const connection = new Connection(RPC, "confirmed");
  const pool = await DLMM.create(connection, new PublicKey(input.pool));
  const active = await pool.getActiveBin();
  const px = Number(active.pricePerToken);
  if (!(px > 0)) throw new Error("Meteora did not name a price.");
  const quoteOnY = input.quote !== "x";
  const base = input.usd / px;
  const xTokens = quoteOnY ? base : input.usd;
  const yTokens = quoteOnY ? input.usd : base;
  const user = new PublicKey(input.owner);
  const position = Keypair.generate();
  const tx = await pool.initializePositionAndAddLiquidityByStrategy({
    positionPubKey: position.publicKey,
    user,
    totalXAmount: new BN(Math.round(xTokens * 10 ** input.x.decimals)),
    totalYAmount: new BN(Math.round(yTokens * 10 ** input.y.decimals)),
    strategy: {
      minBinId: active.binId - 5,
      maxBinId: active.binId + 5,
      strategyType: input.strategy === "curve" ? StrategyType.Curve : input.strategy === "bidask" ? StrategyType.BidAsk : StrategyType.Spot,
    },
    slippage: 1,
  });
  const hash = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = user;
  tx.recentBlockhash = hash.blockhash;
  tx.partialSign(position);
  const provider = await requirePhantom();
  const signed = await provider.signTransaction(tx);
  const signature = await broadcastSigned(signed);
  return { signature, position: position.publicKey.toBase58() };
}

/** A one-sided Meteora range. It rests. When the price trades through it, the pool fee is the user's. This desk does not take the 0.05%. */
export async function openPoolLimit(input: {
  owner: string;
  pool: string;
  side: "buy" | "sell";
  usd: number;
  nameIsX: boolean;
  nameDecimals: number;
  price: number;
  bins: number;
}): Promise<{ signature: string; position: string }> {
  if (!(input.usd >= 5)) throw new Error("A pool limit is at least $5.");
  if (!(input.price > 0)) throw new Error("Meteora did not name a price.");
  const width = Math.min(20, Math.max(1, Math.floor(input.bins)));
  const { Connection, Keypair, PublicKey } = await import("@solana/web3.js");
  const { default: DLMM, StrategyType } = await import(/* @vite-ignore */ "@meteora-ag/dlmm");
  const { BN } = await import(/* @vite-ignore */ "@coral-xyz/anchor");
  const connection = new Connection(RPC, "confirmed");
  const pool = await DLMM.create(connection, new PublicKey(input.pool));
  const active = await pool.getActiveBin();
  const depositX = (input.nameIsX && input.side === "sell") || (!input.nameIsX && input.side === "buy");
  const minBinId = depositX ? active.binId + 1 : active.binId - width;
  const maxBinId = depositX ? active.binId + width : active.binId - 1;
  const nameRaw = Math.round((input.usd / input.price) * 10 ** input.nameDecimals);
  const usdcRaw = Math.round(input.usd * 1_000_000);
  const xRaw = depositX ? (input.nameIsX ? nameRaw : usdcRaw) : 0;
  const yRaw = depositX ? 0 : input.nameIsX ? usdcRaw : nameRaw;
  const user = new PublicKey(input.owner);
  const position = Keypair.generate();
  const tx = await pool.initializePositionAndAddLiquidityByStrategy({
    positionPubKey: position.publicKey,
    user,
    totalXAmount: new BN(Math.max(0, xRaw)),
    totalYAmount: new BN(Math.max(0, yRaw)),
    strategy: {
      minBinId,
      maxBinId,
      strategyType: StrategyType.BidAsk,
      singleSidedX: depositX,
    },
    slippage: 2,
  });
  const hash = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = user;
  tx.recentBlockhash = hash.blockhash;
  tx.partialSign(position);
  const provider = await requirePhantom();
  const signed = await provider.signTransaction(tx);
  const signature = await broadcastSigned(signed);
  return { signature, position: position.publicKey.toBase58() };
}

/** A DLMM this wallet creates. Swaps through it pay the fee to the position. */
export async function openSendaPool(input: { owner: string; mintX: string; mintY: string; price: number; feeBps?: number }): Promise<{ signature: string }> {
  if (!(input.price > 0)) throw new Error("No price to set the pool.");
  const { Connection, PublicKey } = await import("@solana/web3.js");
  const { default: DLMM, ActivationType } = await import(/* @vite-ignore */ "@meteora-ag/dlmm");
  const { BN } = await import(/* @vite-ignore */ "@coral-xyz/anchor");
  const connection = new Connection(RPC, "confirmed");
  const step = 10;
  const activeId = Math.round(Math.log(input.price) / Math.log(1 + step / 10_000));
  const tx = await DLMM.createCustomizablePermissionlessLbPair(
    connection,
    new BN(step),
    new PublicKey(input.mintX),
    new PublicKey(input.mintY),
    new BN(activeId),
    new BN(input.feeBps ?? 25),
    ActivationType.Slot,
    false,
    new PublicKey(input.owner),
  );
  const hash = await connection.getLatestBlockhash("confirmed");
  tx.feePayer = new PublicKey(input.owner);
  tx.recentBlockhash = hash.blockhash;
  const provider = await requirePhantom();
  const signed = await provider.signTransaction(tx);
  return { signature: await broadcastSigned(signed) };
}
