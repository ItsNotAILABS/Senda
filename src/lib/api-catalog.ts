/** The Solana reads. API, MCP, and the agents call this list. Nothing here is a second copy. */

export type ApiOp = {
  id: string;
  method: "GET" | "POST";
  path: string;
  mcp: string;
  group: "Market" | "Token" | "Action";
  line: string;
  query: string;
};

export const SOLANA_OPS: ApiOp[] = [
  { id: "price", method: "GET", path: "/api/v1/solana/token-price", mcp: "token_price", group: "Market", line: "Live USD prices", query: "mints" },
  { id: "trending", method: "GET", path: "/api/v1/solana/trending-tokens", mcp: "trending_tokens", group: "Market", line: "Trending tokens", query: "" },
  { id: "volume", method: "GET", path: "/api/v1/solana/dex-volume-leaderboard", mcp: "dex_volume", group: "Market", line: "Top traded tokens by volume", query: "" },
  { id: "quote", method: "GET", path: "/api/v1/quote", mcp: "swap_quote", group: "Market", line: "Swap route quote", query: "from,to,amount" },
  { id: "depth", method: "GET", path: "/api/v1/solana/liquidity-depth", mcp: "liquidity_depth", group: "Market", line: "Price impact at $100, $1,000, $10,000 and $100,000", query: "mint" },
  { id: "risk", method: "GET", path: "/api/v1/solana/swap-risk-check", mcp: "swap_risk", group: "Token", line: "go, caution, or no-go before a trade", query: "from,to,amount" },
  { id: "safety", method: "GET", path: "/api/v1/solana/token-safety-check", mcp: "token_safety", group: "Token", line: "Rug-risk screen", query: "mint" },
  { id: "launch", method: "GET", path: "/api/v1/solana/token-launch-checklist", mcp: "token_launch", group: "Token", line: "Launch grade A to D", query: "mint" },
  { id: "holders", method: "GET", path: "/api/v1/solana/token-holders", mcp: "holders", group: "Token", line: "Top holders and concentration", query: "mint" },
  { id: "wallet", method: "GET", path: "/api/v1/solana/wallet-portfolio-value", mcp: "wallet", group: "Token", line: "Wallet value in USD", query: "address" },
  { id: "history", method: "GET", path: "/api/v1/solana/transaction-history", mcp: "history", group: "Token", line: "Recent transactions", query: "address" },
  { id: "fee", method: "GET", path: "/api/v1/solana/priority-fee-estimate", mcp: "node_fee", group: "Token", line: "Fee levels", query: "" },
  { id: "validate", method: "GET", path: "/api/v1/solana/wallet-address-validator", mcp: "validate_address", group: "Token", line: "Free address check", query: "address" },
  { id: "history_bars", method: "GET", path: "/api/v1/solana/token-price-history", mcp: "price_history", group: "Market", line: "Candles from the pool, then the chart", query: "mint" },
  { id: "pools", method: "GET", path: "/api/v1/solana/liquidity-pools", mcp: "liquidity_pools", group: "Market", line: "Pools, plus buy and sell flow on the deepest one", query: "mint" },
  { id: "book", method: "GET", path: "/api/v1/solana/order-book", mcp: "order_book", group: "Market", line: "Bids and asks from the swaps on the deepest pools", query: "mint" },
  { id: "launches", method: "GET", path: "/api/v1/solana/new-token-launches", mcp: "new_launches", group: "Market", line: "Newest mints Jupiter just listed, graded", query: "" },
  { id: "basis", method: "GET", path: "/api/v1/solana/wallet-cost-basis", mcp: "cost_basis", group: "Token", line: "Lots implied by USDC in the same transaction", query: "address" },
  { id: "spend", method: "GET", path: "/api/v1/solana/spend-check", mcp: "spend_check", group: "Token", line: "Allow or deny from today's USDC out and a cap", query: "address,usd" },
  { id: "batch", method: "POST", path: "/api/v1/solana/batch-payout", mcp: "batch_payout", group: "Action", line: "Up to 20 USDC, USDT, or SOL payouts. Unsigned. Simulated.", query: "from,legs,asset" },
  { id: "transfer", method: "POST", path: "/api/v1/solana/transfer", mcp: "transfer", group: "Action", line: "One unsigned payment. You sign it.", query: "from,to,amount,asset" },
  { id: "swap", method: "POST", path: "/api/v1/solana/swap-transaction", mcp: "swap_transaction", group: "Action", line: "An unsigned Jupiter swap. You sign it.", query: "from,to,amount,taker" },
  { id: "submit", method: "POST", path: "/api/v1/solana/submit-transaction", mcp: "submit_transaction", group: "Action", line: "Broadcast a transaction you already signed.", query: "signed" },
  { id: "blink", method: "GET", path: "/api/actions/pay", mcp: "pay_action", group: "Action", line: "A Solana Action a wallet can unfurl and sign.", query: "to,amount,asset" },
];

export function opByPath(path: string): ApiOp | undefined {
  return SOLANA_OPS.find((row) => row.path === path);
}

export function opById(id: string): ApiOp | undefined {
  return SOLANA_OPS.find((row) => row.id === id || row.mcp === id);
}
