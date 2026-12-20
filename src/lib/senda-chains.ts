/** Account 2, one row per chain on the receive screen. A charge can use a row only when the address is full. */

import { SENDA_BTC_SEGWIT, SENDA_BTC_TAPROOT, SENDA_EVM, SENDA_SOL, SENDA_USDC } from "@/lib/senda-receive";
import type { EvmPayChain } from "@/lib/usdc-evm";

export type SendaChain = {
  id: string;
  name: string;
  tag: string;
  rail: "usdc" | "sol" | "evm" | "btc";
  address: string;
  evm?: EvmPayChain;
};

function evmAddress(): string {
  return /^0x[a-fA-F0-9]{40}$/.test(SENDA_EVM) ? SENDA_EVM : "";
}

export function sendaChains(): SendaChain[] {
  const evm = evmAddress();
  return [
    { id: "cash", name: "Cash", tag: "USDC", rail: "usdc", address: SENDA_USDC },
    { id: "solana", name: "Solana", tag: "SOL", rail: "sol", address: SENDA_SOL },
    { id: "ethereum", name: "Ethereum", tag: "USDC", rail: "evm", address: evm, evm: "Ethereum" },
    { id: "base", name: "Base", tag: "USDC", rail: "evm", address: evm, evm: "Base" },
    { id: "bnb", name: "BNB Chain", tag: "USDC", rail: "evm", address: evm, evm: "BNB" },
    { id: "polygon", name: "Polygon", tag: "USDC", rail: "evm", address: evm, evm: "Polygon" },
    { id: "hyperevm", name: "HyperEVM", tag: "Lite", rail: "evm", address: evm },
    { id: "robinhood", name: "Robinhood Chain", tag: "", rail: "evm", address: evm },
    { id: "arc", name: "Arc", tag: "", rail: "evm", address: evm },
    { id: "taproot", name: "Bitcoin", tag: "Taproot", rail: "btc", address: /^bc1p[a-z0-9]{20,}$/.test(SENDA_BTC_TAPROOT) ? SENDA_BTC_TAPROOT : "" },
    { id: "segwit", name: "Bitcoin", tag: "Native Segwit", rail: "btc", address: /^bc1q[a-z0-9]{20,}$/.test(SENDA_BTC_SEGWIT) ? SENDA_BTC_SEGWIT : "" },
  ];
}

export function chargeableChains(): SendaChain[] {
  return sendaChains().filter((row) => row.address && (row.rail === "usdc" || row.rail === "sol" || (row.rail === "evm" && row.evm)));
}

export function waitingChains(): SendaChain[] {
  return sendaChains().filter((row) => !row.address || (row.rail === "evm" && !row.evm));
}
