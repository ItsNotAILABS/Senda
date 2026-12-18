/** Who signs a move. The CLI key is devnet SOL only. A card load stays on Phantom. */

export type Signer = "phantom" | "cli" | "none";

export type MoveToken = {
  symbol: string;
  mint: string;
  decimals: number;
  native?: boolean;
  line: string;
};

export const MOVE_TOKENS: MoveToken[] = [
  { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", decimals: 9, native: true, line: "Native on Solana. The CLI key moves devnet SOL. Phantom moves mainnet SOL." },
  { symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6, line: "Mainnet USDC. Phantom signs. The CLI key signs a different mint, on devnet, from $0.01 to $5." },
  { symbol: "USDT", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6, line: "Mainnet USDT. Phantom signs." },
  { symbol: "PYUSD", mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", decimals: 6, line: "PayPal's dollar on Solana. Phantom signs. A card that only named USDC will refuse it." },
  { symbol: "jitoSOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", decimals: 9, line: "Jito's staked SOL. Phantom signs." },
  { symbol: "mSOL", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", decimals: 9, line: "Marinade's staked SOL. Phantom signs." },
  { symbol: "bSOL", mint: "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", decimals: 9, line: "BlazeStake's staked SOL. Phantom signs." },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", decimals: 6, line: "Jupiter's token. Phantom signs a transfer. A swap is still a quote." },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", decimals: 5, line: "BONK. Phantom signs." },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", decimals: 6, line: "dogwifhat. Phantom signs." },
  { symbol: "wETH", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", decimals: 8, line: "Wormhole ETH on Solana. Phantom signs." },
  { symbol: "cbBTC", mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", decimals: 8, line: "Coinbase wrapped bitcoin on Solana. Phantom signs." },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", decimals: 6, line: "Raydium. Phantom signs a transfer." },
  { symbol: "ORCA", mint: "orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE", decimals: 6, line: "Orca. Phantom signs a transfer." },
  { symbol: "JTO", mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", decimals: 9, line: "Jito. Phantom signs a transfer." },
  { symbol: "PYTH", mint: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", decimals: 6, line: "Pyth. Phantom signs a transfer." },
  { symbol: "HNT", mint: "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", decimals: 8, line: "Helium. Phantom signs a transfer." },
  { symbol: "KMNO", mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS", decimals: 6, line: "Kamino. Phantom signs a transfer." },
  { symbol: "W", mint: "85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ", decimals: 6, line: "Wormhole. Phantom signs a transfer." },
];

export type MoneyTail = {
  id: string;
  asset: string;
  chain: string;
  signer: Signer;
  line: string;
};

const CLOSED = "The sheet did not name a chain this desk signs.";

export function cardTail(id: string): MoneyTail {
  if (id === "mpay") {
    return { id, asset: "SOL or USDC", chain: "Solana, Ethereum, Base, BNB", signer: "phantom", line: "Phantom signs. SOL on Solana. USDC on Ethereum, Base, and BNB. The CLI key is devnet and cannot load this card." };
  }
  if (id === "solcard") {
    return { id, asset: "USDC or SOL", chain: "Solana", signer: "phantom", line: "Phantom signs Solana USDC or SOL. They may keep 5% plus $10. The CLI key cannot load this card." };
  }
  if (id === "pintopay") return { id, asset: "TRON", chain: "TRON", signer: "none", line: "TRON only. Nothing is signed." };
  if (id === "fasqon") return { id, asset: "", chain: "", signer: "none", line: "Not live. Nothing is signed." };
  return { id, asset: "", chain: "", signer: "none", line: CLOSED };
}

export function cliCanMove(symbol: string, cluster: string): { ok: true } | { ok: false; why: string } {
  if (cluster !== "devnet") return { ok: false, why: "The CLI wallet signs devnet only. Nothing was sent." };
  if (symbol === "SOL" || symbol === "USDC") return { ok: true };
  return { ok: false, why: `${symbol || "That token"} is not a CLI send. Phantom moves it on mainnet. Nothing was sent.` };
}
