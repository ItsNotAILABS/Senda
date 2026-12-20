/** Cash out through Peer. Base USDC goes into escrow. A buyer pays the handle. */

import { createPublicClient, createWalletClient, custom, erc20Abi, http, type Address, type WalletClient } from "viem";
import { base } from "viem/chains";

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address;

export type PeerRail = { id: string; currencies: string[]; hint: string };

type Eth = { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };

function ethereum(): Eth {
  const eth = (window as { ethereum?: Eth }).ethereum;
  if (!eth) throw new Error("Open this in a browser with MetaMask. Cash-out signs on Base.");
  return eth;
}

async function signer(): Promise<{ wallet: WalletClient; account: Address }> {
  const eth = ethereum();
  const wallet = createWalletClient({ chain: base, transport: custom(eth) });
  try {
    await wallet.switchChain({ id: base.id });
  } catch {
    await eth.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId: "0x2105", chainName: "Base", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://mainnet.base.org"] }],
    });
  }
  const accounts = await wallet.requestAddresses();
  const account = accounts[0];
  if (!account) throw new Error("MetaMask did not give an account.");
  return { wallet: createWalletClient({ account, chain: base, transport: custom(eth) }), account };
}

export async function peerRails(): Promise<PeerRail[]> {
  const { createPeer } = await import("@zkp2p/sdk");
  const peer = createPeer({ environment: "production" });
  return peer.sell.capabilities().platforms.map((row) => ({
    id: row.platform,
    currencies: [...row.currencies],
    hint: row.payeeHint,
  }));
}

/** What they receive after a faster fill. 100 bps on $50 is $49.50. Peer caps this at 100. */
export function theyReceive(usd: number, premiumBps: number): number {
  const bps = Math.min(100, Math.max(0, Math.round(premiumBps)));
  return Math.round(usd * (10000 - bps)) / 10000;
}

export async function cashOut(input: { usd: number; platform: string; payee: string; currency?: string; premiumBps?: number }): Promise<{ depositId: string; txHash: string }> {
  const { createPeer, usdc, isPeerError } = await import("@zkp2p/sdk");
  const { wallet, account } = await signer();
  const amount = usdc(input.usd);
  const reader = createPublicClient({ chain: base, transport: http("https://mainnet.base.org") });
  const held = await reader.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [account] });
  if (held < amount) {
    const have = (Number(held) / 1e6).toFixed(2);
    throw new Error(`That wallet has $${have} USDC on Base. This cash-out spends Base USDC, not the Solana balance.`);
  }
  const peer = createPeer({ environment: "production" });
  const currency = input.currency || "USD";
  const premiumBps = input.premiumBps && input.premiumBps > 0 ? Math.min(100, Math.round(input.premiumBps)) : 0;
  try {
    const sale = await peer.sell(
      {
        amount,
        receive: { platform: input.platform, currency: currency as "USD", payee: input.payee.trim().replace(/^@/, "") },
        ...(premiumBps ? { premiumBps } : {}),
      },
      { signer: wallet },
    );
    return { depositId: sale.depositId, txHash: sale.txHash };
  } catch (error) {
    if (isPeerError(error)) throw new Error(error.remediation || error.message);
    throw error;
  }
}

export async function cashStatus(depositId: string): Promise<{ state: string; line: string }> {
  const { createPeer } = await import("@zkp2p/sdk");
  const peer = createPeer({ environment: "production" });
  const order = await peer.sell.order(depositId);
  const line = typeof order.explain === "function" ? order.explain() : order.state;
  return { state: order.state, line: String(line) };
}

export async function baseAccount(): Promise<string> {
  const { account } = await signer();
  return account;
}

export async function baseUsdc(account: string): Promise<number> {
  const reader = createPublicClient({ chain: base, transport: http("https://mainnet.base.org") });
  const held = await reader.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [account as Address] });
  return Number(held) / 1e6;
}

/** The claim holds Solana USDC. This signs that code and sends it to a Base address. */
export async function bridgeClaim(input: { secret: Uint8Array; from: string; usd: number; to: string }): Promise<string> {
  const { getUsdcBridge } = await import("@/lib/lifi");
  const quoted = await getUsdcBridge({ data: { rail: "base", usd: input.usd, fromAddress: input.from, toAddress: input.to } });
  if ("error" in quoted) throw new Error(quoted.error);
  const { Buffer } = await import("buffer");
  const { Keypair, VersionedTransaction, Transaction } = await import("@solana/web3.js");
  const { broadcastSigned } = await import("@/lib/phantom");
  const raw = Buffer.from(quoted.tx, "base64");
  const key = Keypair.fromSecretKey(input.secret);
  try {
    const vtx = VersionedTransaction.deserialize(raw);
    vtx.sign([key]);
    return broadcastSigned(vtx);
  } catch {
    const tx = Transaction.from(raw);
    tx.partialSign(key);
    return broadcastSigned(tx);
  }
}

export async function sendToPerson(input: { usd: number; platform: string; payee: string; currency?: string; solanaOwner: string; premiumBps?: number }): Promise<{ depositId: string; txHash: string }> {
  const premium = input.premiumBps && input.premiumBps > 0 ? Math.min(100, Math.round(input.premiumBps)) : 0;
  const speed = premium >= 100 ? "fastest" : premium >= 50 ? "faster" : "standard";
  const { railBps } = await import("@/lib/desk-fee");
  const { takeCut } = await import("@/lib/fee-take");
  await takeCut({ owner: input.solanaOwner, usd: input.usd, bps: railBps(speed), lane: `rail-${speed}` });
  const account = await baseAccount();
  let have = await baseUsdc(account);
  if (have + 0.02 < input.usd) {
    const { bestSolanaToBase, settleToUsdc } = await import("@/lib/settle-routes");
    const { sendLifiSolana } = await import("@/lib/lifi-solana");
    const settled = await settleToUsdc(input.solanaOwner, input.usd);
    const route = await bestSolanaToBase({ usd: input.usd, from: input.solanaOwner, to: account });
    await sendLifiSolana(route.tx);
    for (let i = 0; i < 20; i += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 8000));
      have = await baseUsdc(account);
      if (have + 0.02 >= input.usd) break;
    }
    if (have + 0.02 < input.usd) {
      throw new Error(`${settled ? `${settled} ` : ""}${route.tool} is still moving $${route.toUi.toFixed(2)} to Base. Press pay again. Nothing has been sent to them.`);
    }
  }
  const sold = await cashOut({ usd: input.usd, platform: input.platform, payee: input.payee, currency: input.currency, premiumBps: input.premiumBps });
  return sold;
}

export async function takeBack(depositId: string): Promise<string> {
  const { createPeer, isPeerError } = await import("@zkp2p/sdk");
  const { wallet } = await signer();
  const peer = createPeer({ environment: "production" });
  try {
    const done = await peer.sell.withdraw(depositId, { signer: wallet });
    return done.withdrawTxHash;
  } catch (error) {
    if (isPeerError(error)) throw new Error(error.remediation || error.message);
    throw error;
  }
}

/** Chains Peer can pull USDC from before the buyer pays the app. */
export async function peerChains(): Promise<string[]> {
  const { createPeer } = await import("@zkp2p/sdk");
  const peer = createPeer({ environment: "production" });
  const caps = await peer.sell.sourceCapabilities();
  return caps.chains
    .filter((row) => !row.disabled && row.depositEnabled && row.tokens.some((token) => token.symbol === "USDC"))
    .map((row) => row.displayName || row.name);
}
