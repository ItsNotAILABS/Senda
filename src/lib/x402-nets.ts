/** x402 v2 exact tickets. One price, every chain that can pay that address. The fee is the desk cut, not a second price. */

import { PublicKey } from "@solana/web3.js";
import { SOLANA_MAINNET, USDC_MAINNET, X402_VERSION } from "./agent-rail/payments.ts";
import type { EvmPayChain } from "./usdc-evm.ts";

export type X402Net = {
  id: string;
  label: string;
  kind: "solana" | "evm";
  network: string;
  asset: string;
  decimals: number;
  evm?: EvmPayChain;
};

export const X402_NETS: readonly X402Net[] = [
  { id: "solana", label: "Solana", kind: "solana", network: SOLANA_MAINNET, asset: USDC_MAINNET, decimals: 6 },
  { id: "ethereum", label: "Ethereum", kind: "evm", network: "eip155:1", asset: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6, evm: "Ethereum" },
  { id: "base", label: "Base", kind: "evm", network: "eip155:8453", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6, evm: "Base" },
  { id: "arbitrum", label: "Arbitrum", kind: "evm", network: "eip155:42161", asset: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6, evm: "Arbitrum" },
  { id: "optimism", label: "Optimism", kind: "evm", network: "eip155:10", asset: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6, evm: "Optimism" },
  { id: "polygon", label: "Polygon", kind: "evm", network: "eip155:137", asset: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6, evm: "Polygon" },
  { id: "avalanche", label: "Avalanche", kind: "evm", network: "eip155:43114", asset: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", decimals: 6, evm: "Avalanche" },
  { id: "bnb", label: "BNB Chain", kind: "evm", network: "eip155:56", asset: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18, evm: "BNB" },
];

export type X402Accept = {
  id: string;
  label: string;
  kind: "solana" | "evm";
  scheme: "exact";
  network: string;
  amount: string;
  asset: string;
  payTo: string;
  maxTimeoutSeconds: 60;
  extra: { name: "USDC"; decimals: number; feeBps: number; feeUsd: string };
  evm?: EvmPayChain;
};

export type X402Ticket = {
  x402Version: 2;
  resource: { url: string; description: string; mimeType: "application/json" };
  accepts: X402Accept[];
  fee: { bps: number; usd: number; line: string };
  usd: number;
};

/** Same cut as a desk send. Under $5 free. 0.10% after that, no ceiling. */
function deskCut(usd: number): { usd: number; line: string } {
  if (!(usd >= 5)) return { usd: 0, line: "Under $5 a USDC send is free." };
  const raw = (usd * 10) / 10_000;
  const fee = Math.round(raw * 100) / 100;
  const usdFee = fee >= 0.01 ? fee : Math.round(raw * 10_000) / 10_000;
  return { usd: usdFee, line: `They receive the full amount. You pay $${usdFee.toFixed(2)} on top. 0.10%, and it does not stop at $0.50.` };
}

function atoms(usd: number, decimals: number): string {
  const cents = BigInt(Math.round(usd * 100));
  return (cents * 10n ** BigInt(decimals - 2)).toString();
}

function netsFor(payTo: string): X402Net[] | { error: string } {
  if (/^0x[a-fA-F0-9]{40}$/.test(payTo)) return X402_NETS.filter((row) => row.kind === "evm");
  try {
    new PublicKey(payTo);
    return X402_NETS.filter((row) => row.kind === "solana");
  } catch {
    return { error: "The payee is not a Solana address or an Ethereum address." };
  }
}

/** The payee gets this price. The desk cut, if any, is extra and only collected on Solana. */
export function x402Ticket(input: { payTo: string; usd: number; description: string; url: string }): X402Ticket | { error: string } {
  const payTo = input.payTo.trim();
  const nets = netsFor(payTo);
  if ("error" in nets) return nets;
  if (!Number.isFinite(input.usd) || input.usd < 0.01 || input.usd > 100) return { error: "An exact ticket is $0.01 to $100." };
  const cents = Math.round(input.usd * 100);
  if (Math.abs(cents - input.usd * 100) > 0.01) return { error: "Price the ticket in cents." };
  const description = input.description.replace(/\s+/g, " ").trim();
  if (description.length < 2 || description.length > 80) return { error: "Name the resource." };
  const url = input.url.trim();
  if (!url.startsWith("/") || url.includes(" ")) return { error: "The resource path has to start with /." };
  const cut = deskCut(input.usd);
  const fee = { bps: cut.usd > 0 ? 10 : 0, usd: cut.usd, line: cut.why };
  const sol = nets[0]?.kind === "solana" ? new PublicKey(payTo).toBase58() : payTo;
  return {
    x402Version: X402_VERSION,
    resource: { url, description, mimeType: "application/json" },
    fee,
    usd: cents / 100,
    accepts: nets.map((row) => ({
      id: row.id,
      label: row.label,
      kind: row.kind,
      scheme: "exact" as const,
      network: row.network,
      amount: atoms(input.usd, row.decimals),
      asset: row.asset,
      payTo: row.kind === "solana" ? sol : payTo,
      maxTimeoutSeconds: 60 as const,
      extra: { name: "USDC" as const, decimals: row.decimals, feeBps: fee.bps, feeUsd: fee.usd.toFixed(2) },
      evm: row.evm,
    })),
  };
}
