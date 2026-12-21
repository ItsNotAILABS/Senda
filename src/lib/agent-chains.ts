/** Chains an agent may name. A row with sign false is not a send. Circle addresses are the issuer's native USDC. */

export type AgentChain = {
  id: string;
  name: string;
  kind: "solana" | "evm";
  chainId: number | null;
  usdc: string;
  circle: boolean;
  sign: boolean;
  note: string;
};

export const AGENT_CHAINS: readonly AgentChain[] = [
  { id: "solana", name: "Solana", kind: "solana", chainId: null, usdc: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", circle: true, sign: true, note: "The wallet that is connected sends. Buys land on that same wallet." },
  { id: "ethereum", name: "Ethereum", kind: "evm", chainId: 1, usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", circle: true, sign: true, note: "This desk can ask the Ethereum account to send this USDC." },
  { id: "base", name: "Base", kind: "evm", chainId: 8453, usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", circle: true, sign: true, note: "This desk can ask the Ethereum account to send this USDC." },
  { id: "arbitrum", name: "Arbitrum", kind: "evm", chainId: 42161, usdc: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", circle: true, sign: true, note: "This desk can ask the Ethereum account to send this USDC." },
  { id: "optimism", name: "Optimism", kind: "evm", chainId: 10, usdc: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", circle: true, sign: true, note: "This desk can ask the Ethereum account to send this USDC." },
  { id: "polygon", name: "Polygon", kind: "evm", chainId: 137, usdc: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", circle: true, sign: true, note: "This desk can ask the Ethereum account to send this USDC." },
  { id: "avalanche", name: "Avalanche", kind: "evm", chainId: 43114, usdc: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", circle: true, sign: true, note: "This desk can ask the Ethereum account to send this USDC." },
  { id: "bnb", name: "BNB Chain", kind: "evm", chainId: 56, usdc: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", circle: false, sign: true, note: "This desk already sends this token. It is not Circle native USDC." },
  { id: "linea", name: "Linea", kind: "evm", chainId: 59144, usdc: "0x176211869cA2b568f2A7D4EE941E073a821EE1ff", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "zksync", name: "ZKsync Era", kind: "evm", chainId: 324, usdc: "0x1d17CBcF0D6D143135aE902365D2E5e2A16538D4", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "celo", name: "Celo", kind: "evm", chainId: 42220, usdc: "0xcebA9300f2b948710d2653dD7B07f33A8B32118C", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "unichain", name: "Unichain", kind: "evm", chainId: 130, usdc: "0x078D782b760474a361dDA0AF3839290b0EF57AD6", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "worldchain", name: "World Chain", kind: "evm", chainId: 480, usdc: "0x79A02482A880bCe3F13E09da970dC34dB4cD24D1", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "sonic", name: "Sonic", kind: "evm", chainId: 146, usdc: "0x29219dd400f2Bf60E5a23d13Be72B486D4038894", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "hyperevm", name: "HyperEVM", kind: "evm", chainId: 999, usdc: "0xb88339CB7199b77E23DB6E890353E22632Ba630f", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
  { id: "sei", name: "Sei", kind: "evm", chainId: 1329, usdc: "0xe15fC38F6D8c56aF07bbCBe3BAf5708A2Bf42392", circle: true, sign: false, note: "Named for the agent. This desk does not send USDC here." },
];

export function agentChains() {
  const evm = AGENT_CHAINS.filter((row) => row.kind === "evm");
  return {
    schema: "senda.agent-chains.v1",
    solana: 1,
    evm: evm.length,
    signHere: AGENT_CHAINS.filter((row) => row.sign).map((row) => row.id),
    rows: AGENT_CHAINS,
  };
}
