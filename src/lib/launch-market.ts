/** A Raydium LaunchLab curve, or a Raydium USDC pool, as one more lane. Jupiter, Ultra, Raydium, and DFlow are still asked. The wallet signs the quote that returns the most. */

import { confirmSig, sendPartial, sendVersioned } from "@/lib/phantom";
import { routePro } from "@/lib/route-pro";
import { launched, type Launched } from "@/lib/launched";

const RPC = "https://solana-rpc.publicnode.com";
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const META = "https://senda.pocketnova.app/favicon.svg";

type SignedTx = { sign: (keys: unknown[]) => void; serialize: () => Uint8Array };
type Built = {
  transaction?: { serialize: () => Uint8Array };
  transactions?: SignedTx[];
  signers?: unknown[][];
};

async function kit(owner: string) {
  const { Connection, PublicKey } = await import("@solana/web3.js");
  const sdk = await import("@raydium-io/raydium-sdk-v2");
  const { default: BN } = await import("bn.js");
  const connection = new Connection(RPC, "confirmed");
  const raydium = await sdk.Raydium.load({
    connection,
    owner: new PublicKey(owner),
    cluster: "mainnet",
    disableFeatureCheck: true,
    disableLoadToken: true,
  });
  return { sdk, BN, PublicKey, raydium };
}

async function sendBuilt(built: Built): Promise<string> {
  const many = built.transactions ?? [];
  if (many.length) {
    let last = "";
    for (let i = 0; i < many.length; i++) {
      const tx = many[i];
      const keys = built.signers?.[i] ?? [];
      if (keys.length) tx.sign(keys);
      last = await sendPartial(tx);
      if (i < many.length - 1) await confirmSig(last);
    }
    return last;
  }
  if (!built.transaction) throw new Error("Raydium did not build a transaction. Nothing was sent.");
  return sendVersioned(built.transaction);
}

/** Creates the mint and the SOL bonding curve. A non-zero buy is in that same signature. */
export async function launchCurve(input: {
  owner: string;
  name: string;
  symbol: string;
  buyLamports: string;
  lockSeconds?: number;
}): Promise<{ signature: string; mint: string; poolId: string }> {
  const name = input.name.trim().slice(0, 32);
  const symbol = input.symbol.trim().toUpperCase();
  if (name.length < 2) throw new Error("Name the coin. Nothing was created.");
  if (!/^[A-Z][A-Z0-9]{1,9}$/.test(symbol)) throw new Error("Ticker is 2 to 10 letters. Nothing was created.");
  const buying = input.buyLamports !== "0";
  if (buying && !/^[1-9]\d+$/.test(input.buyLamports)) throw new Error("The launch buy is not a whole lamport amount. Nothing was created.");
  if (buying) {
    const lamports = BigInt(input.buyLamports);
    if (lamports < 1_000_000n || lamports > 5_000_000_000n) {
      throw new Error("The launch buy is 0.001 to 5 SOL. Nothing was created.");
    }
  }
  const { sdk, BN, PublicKey, raydium } = await kit(input.owner);
  const { Keypair } = await import("@solana/web3.js");
  const mint = Keypair.generate();
  const slip = new BN(routePro().slippageBps);
  const lock = input.lockSeconds ?? 0;
  const built = await raydium.launchpad.createLaunchpad({
    mintA: mint.publicKey,
    name,
    symbol,
    uri: META,
    decimals: 6,
    migrateType: "cpmm",
    configId: sdk.LAUNCHPAD_CONFIG,
    createOnly: !buying,
    buyAmount: new BN(buying ? input.buyLamports : "1"),
    slippage: slip,
    extraSigners: [mint],
    skipCheckMintB: true,
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 600_000, microLamports: 100_000 },
    ...(lock > 0 ? { cliffPeriod: new BN(String(lock)), unlockPeriod: new BN(String(lock)) } : {}),
  });
  const signature = await sendBuilt(built as Built);
  const poolId = sdk.getPdaLaunchpadPoolId(sdk.LAUNCHPAD_PROGRAM, mint.publicKey, new PublicKey(WSOL)).publicKey.toBase58();
  return { signature, mint: mint.publicKey.toBase58(), poolId };
}

/** Pays the Raydium creator fee vault out to the wallet that launched. Nothing is claimed if the vault is empty. */
export async function claimCurveFee(input: { owner: string }): Promise<string> {
  const { sdk, PublicKey, raydium } = await kit(input.owner);
  const built = await raydium.launchpad.claimCreatorFee({
    mintB: new PublicKey(WSOL),
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 200_000, microLamports: 100_000 },
  });
  return sendBuilt(built as unknown as Built);
}

/** Buys the bonding curve. `amountRaw` is lamports when the quote is SOL, or the quote's raw units otherwise. */
export async function buyCurve(input: { owner: string; mint: string; amountRaw: string; quoteMint?: string }): Promise<string> {
  if (!/^[1-9]\d+$/.test(input.amountRaw)) throw new Error("The buy amount is empty. The curve was not asked.");
  const { sdk, BN, PublicKey, raydium } = await kit(input.owner);
  const built = await raydium.launchpad.buyToken({
    mintA: new PublicKey(input.mint),
    mintB: new PublicKey(input.quoteMint || WSOL),
    buyAmount: new BN(input.amountRaw),
    slippage: new BN(routePro().slippageBps),
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 400_000, microLamports: 100_000 },
  });
  return sendBuilt(built as unknown as Built);
}

/** Sells tokens back to the bonding curve. `tokenRaw` is the coin's raw amount (6 decimals on a Senda launch). */
export async function sellCurve(input: { owner: string; mint: string; tokenRaw: string; quoteMint?: string }): Promise<string> {
  if (!/^[1-9]\d+$/.test(input.tokenRaw)) throw new Error("The sell amount is empty. The curve was not asked.");
  const { sdk, BN, PublicKey, raydium } = await kit(input.owner);
  const built = await raydium.launchpad.sellToken({
    mintA: new PublicKey(input.mint),
    mintB: new PublicKey(input.quoteMint || WSOL),
    sellAmount: new BN(input.tokenRaw),
    slippage: new BN(routePro().slippageBps),
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 400_000, microLamports: 100_000 },
  });
  return sendBuilt(built as unknown as Built);
}

/** Swaps a Raydium CPMM directly. The router also asks Jupiter, Ultra, and DFlow before it picks. */
export async function swapPool(input: { owner: string; poolId: string; mintIn: string; rawIn: string }): Promise<string> {
  if (!/^[1-9]\d+$/.test(input.rawIn)) throw new Error("The swap amount is empty. The pool was not asked.");
  const { sdk, BN, raydium } = await kit(input.owner);
  const { poolInfo, poolKeys, computePoolInfo } = await raydium.cpmm.getPoolInfoFromRpc(input.poolId);
  const output = input.mintIn === poolInfo.mintA.address ? poolInfo.mintB.address : poolInfo.mintA.address;
  if (input.mintIn !== poolInfo.mintA.address && input.mintIn !== poolInfo.mintB.address) {
    throw new Error("That coin is not in this pool. Nothing was sent.");
  }
  const slip = routePro().slippageBps / 10_000;
  const computed = raydium.cpmm.computeSwapAmount({
    pool: computePoolInfo,
    amountIn: new BN(input.rawIn),
    outputMint: output,
    slippage: slip,
  });
  const built = await raydium.cpmm.swap({
    poolInfo,
    poolKeys,
    baseIn: input.mintIn === poolInfo.mintA.address,
    inputAmount: computed.amountIn,
    swapResult: computed.swapResult,
    slippage: slip,
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 400_000, microLamports: 100_000 },
  });
  return sendBuilt(built as unknown as Built);
}

async function solUsd(): Promise<number> {
  const res = await fetch(`https://lite-api.jup.ag/price/v3?ids=${WSOL}`, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) return 0;
  const body = (await res.json()) as Record<string, { usdPrice?: number }>;
  return Number(body[WSOL]?.usdPrice) || 0;
}

/** The trade ticket's dollars. Jupiter, Ultra, Raydium, DFlow, and this coin's curve or pool are all asked. */
export async function tradeHouse(input: {
  owner: string;
  house: Pick<Launched, "mint" | "kind" | "pool">;
  side: "buy" | "sell";
  usd: number;
  price: number;
}): Promise<string> {
  if (input.side === "sell" && !(input.price > 0)) {
    throw new Error("The tape has no dollar price yet. Sell a token amount on Launch. Every venue is still asked from there.");
  }
  const { signRoute } = await import("@/lib/jup-sign");
  const buying = input.side === "buy";
  const amount = buying
    ? Math.max(1, Math.round(input.usd * 1_000_000))
    : Math.max(1, Math.floor((input.usd / input.price) * 1_000_000));
  const done = await signRoute({
    owner: input.owner,
    inputMint: buying ? USDC : input.house.mint,
    outputMint: buying ? input.house.mint : USDC,
    amountRaw: amount,
    outDecimals: 6,
    inDecimals: 6,
    usd: input.usd,
    alsoCurve: input.house.kind !== "usdc",
    curveQuote: WSOL,
  });
  return done.signature;
}

type Lane = { route: string; out: bigint; outUi: number; sign: () => Promise<string> };

function asRaw(value: { toString?: () => string } | undefined): bigint {
  const text = value?.toString?.() || "0";
  return /^\d+$/.test(text) ? BigInt(text) : 0n;
}

/** Jupiter and the other books call this. It only adds a lane. It does not replace them. */
export async function curveLanes(input: {
  owner: string;
  inputMint: string;
  outputMint: string;
  amountRaw: number;
  usd: number;
  alsoCurve?: boolean;
  curveQuote?: string;
}): Promise<Lane[]> {
  const house = launched().find((row) => row.mint === input.inputMint || row.mint === input.outputMint);
  if (house?.kind === "usdc") {
    if (!house.pool) return [];
    const lane = await poolLane({
      owner: input.owner,
      poolId: house.pool,
      mintIn: input.inputMint,
      rawIn: String(Math.floor(input.amountRaw)),
      outputMint: input.outputMint,
    }).catch(() => null);
    return lane ? [lane] : [];
  }
  const tokenMint = house?.mint || (input.alsoCurve ? (input.outputMint === USDC || input.outputMint === WSOL ? input.inputMint : input.outputMint) : "");
  if (!tokenMint || tokenMint === USDC || tokenMint === WSOL) return [];
  const buying = input.outputMint === tokenMint;
  if (buying) {
    let mintB = input.inputMint;
    let raw = String(Math.floor(input.amountRaw));
    if (input.inputMint === USDC) {
      const px = await solUsd();
      if (!(px > 0) || !(input.usd > 0)) return [];
      mintB = input.curveQuote || WSOL;
      raw = mintB === WSOL ? String(Math.round((input.usd / px) * 1_000_000_000)) : String(Math.round(input.usd * 1_000_000));
    }
    const lane = await holdCurveBuy(input.owner, tokenMint, raw, mintB).catch(() => null);
    return lane ? [lane] : [];
  }
  if (input.inputMint !== tokenMint) return [];
  const lane = await holdCurveSell(input.owner, tokenMint, String(Math.floor(input.amountRaw)), input.curveQuote || WSOL, input.outputMint).catch(() => null);
  return lane ? [lane] : [];
}

async function holdCurveBuy(owner: string, mint: string, amountRaw: string, quoteMint: string): Promise<Lane | null> {
  if (!/^[1-9]\d*$/.test(amountRaw)) return null;
  const { sdk, BN, PublicKey, raydium } = await kit(owner);
  const built = await raydium.launchpad.buyToken({
    mintA: new PublicKey(mint),
    mintB: new PublicKey(quoteMint),
    buyAmount: new BN(amountRaw),
    slippage: new BN(routePro().slippageBps),
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 400_000, microLamports: 100_000 },
  });
  const info = built.extInfo as { amountA?: { amount?: { toString?: () => string } } } | undefined;
  const out = asRaw(info?.amountA?.amount);
  if (out <= 0n) return null;
  return {
    route: "Launch curve",
    out,
    outUi: Number(out) / 1_000_000,
    sign: () => sendBuilt(built as unknown as Built),
  };
}

async function holdCurveSell(owner: string, mint: string, tokenRaw: string, quoteMint: string, outputMint: string): Promise<Lane | null> {
  if (!/^[1-9]\d*$/.test(tokenRaw)) return null;
  const { sdk, BN, PublicKey, raydium } = await kit(owner);
  const built = await raydium.launchpad.sellToken({
    mintA: new PublicKey(mint),
    mintB: new PublicKey(quoteMint),
    sellAmount: new BN(tokenRaw),
    slippage: new BN(routePro().slippageBps),
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 400_000, microLamports: 100_000 },
  });
  const info = built.extInfo as { amountB?: { toString?: () => string } } | undefined;
  const quoteOut = asRaw(info?.amountB);
  if (quoteOut <= 0n) return null;
  let out = quoteOut;
  if (outputMint === USDC && quoteMint === WSOL) {
    const px = await solUsd();
    out = px > 0 ? BigInt(Math.max(1, Math.floor((Number(quoteOut) / 1e9) * px * 1e6))) : 1n;
  }
  return {
    route: "Launch curve",
    out,
    outUi: Number(out) / (outputMint === WSOL ? 1e9 : 1e6),
    sign: () => sendBuilt(built as unknown as Built),
  };
}

async function poolLane(input: { owner: string; poolId: string; mintIn: string; rawIn: string; outputMint: string }): Promise<Lane | null> {
  if (!/^[1-9]\d*$/.test(input.rawIn)) return null;
  const { sdk, BN, raydium } = await kit(input.owner);
  const slip = routePro().slippageBps / 10_000;
  const { poolInfo, poolKeys, computePoolInfo } = await raydium.cpmm.getPoolInfoFromRpc(input.poolId);
  const computed = raydium.cpmm.computeSwapAmount({
    pool: computePoolInfo,
    amountIn: new BN(input.rawIn),
    outputMint: input.outputMint,
    slippage: slip,
  });
  const out = asRaw(computed.amountOut);
  if (out <= 0n) return null;
  const built = await raydium.cpmm.swap({
    poolInfo,
    poolKeys,
    baseIn: input.mintIn === poolInfo.mintA.address,
    inputAmount: computed.amountIn,
    swapResult: computed.swapResult,
    slippage: slip,
    txVersion: sdk.TxVersion.V0,
    computeBudgetConfig: { units: 400_000, microLamports: 100_000 },
  });
  return {
    route: "Raydium pool",
    out,
    outUi: Number(out) / 1_000_000,
    sign: () => sendBuilt(built as unknown as Built),
  };
}

/** A launch-desk buy. SOL or the curve's quote goes in. Jupiter and the other books are asked for the same size. */
export async function fillCurveBuy(input: { owner: string; mint: string; sol: number; symbol?: string; quoteMint?: string }): Promise<string> {
  if (!(input.sol >= 0.001) || input.sol > 5) throw new Error("The buy is 0.001 to 5 of the quote token.");
  const { signRoute } = await import("@/lib/jup-sign");
  const quote = input.quoteMint || WSOL;
  const px = quote === WSOL ? await solUsd() : 1;
  const usd = quote === WSOL ? (px > 0 ? input.sol * px : input.sol) : input.sol;
  const done = await signRoute({
    owner: input.owner,
    inputMint: quote,
    outputMint: input.mint,
    amountRaw: quote === WSOL ? Math.round(input.sol * 1_000_000_000) : Math.round(input.sol * 1_000_000),
    outDecimals: 6,
    inDecimals: quote === WSOL ? 9 : 6,
    usd,
    symbol: input.symbol,
    paidSymbol: quote === WSOL ? "SOL" : "USD1",
    recvSymbol: input.symbol,
    alsoCurve: true,
    curveQuote: quote,
  });
  return done.signature;
}

/** A launch-desk sell. Jupiter is asked to pay USDC. The curve is asked to pay its quote. The larger one signs. */
export async function fillCurveSell(input: { owner: string; mint: string; tokenUi: number; symbol?: string; quoteMint?: string }): Promise<string> {
  const raw = Math.floor(input.tokenUi * 1_000_000);
  if (raw < 1) throw new Error("Sell at least one raw unit.");
  const { signRoute } = await import("@/lib/jup-sign");
  const done = await signRoute({
    owner: input.owner,
    inputMint: input.mint,
    outputMint: USDC,
    amountRaw: raw,
    outDecimals: 6,
    inDecimals: 6,
    usd: Math.max(0.1, input.tokenUi > 0 ? 1 : 0.1),
    symbol: input.symbol,
    paidSymbol: input.symbol,
    recvSymbol: "USDC",
    alsoCurve: true,
    curveQuote: input.quoteMint || WSOL,
  });
  return done.signature;
}

/** A USDC-pair buy or sell. The pool is one lane. Jupiter and the other books are the rest. */
export async function fillPool(input: { owner: string; mint: string; side: "buy" | "sell"; usd?: number; tokenUi?: number; symbol?: string }): Promise<string> {
  const { signRoute } = await import("@/lib/jup-sign");
  if (input.side === "buy") {
    const usd = input.usd || 0;
    if (!(usd > 0)) throw new Error("Enter the USDC to swap.");
    const done = await signRoute({
      owner: input.owner,
      inputMint: USDC,
      outputMint: input.mint,
      amountRaw: Math.max(1, Math.round(usd * 1_000_000)),
      outDecimals: 6,
      inDecimals: 6,
      usd,
      symbol: input.symbol,
      paidSymbol: "USDC",
      recvSymbol: input.symbol,
    });
    return done.signature;
  }
  const raw = Math.floor((input.tokenUi || 0) * 1_000_000);
  if (raw < 1) throw new Error("Sell at least one raw unit.");
  const done = await signRoute({
    owner: input.owner,
    inputMint: input.mint,
    outputMint: USDC,
    amountRaw: raw,
    outDecimals: 6,
    inDecimals: 6,
    usd: 1,
    symbol: input.symbol,
    paidSymbol: input.symbol,
    recvSymbol: "USDC",
  });
  return done.signature;
}
