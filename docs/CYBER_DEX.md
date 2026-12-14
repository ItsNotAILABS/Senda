# CYBER_DEX / Liquify

Independent Ethereum chain-1 quote provider at https://github.com/FreddyCreates/Cyber_Dex. Senda's existing Solana swaps and wallet signing are unchanged. The Liquify Global desk includes a CYBER quote comparison panel. Set server-only SENDA_CYBER_ENABLED=true, SENDA_CYBER_ORIGIN=https://your-reviewed-cyber-host, SENDA_CYBER_KEY (same as upstream CYBER_API_KEY). No client-side keys. Configure the trusted upstream with ETH_RPC_URL and protect it with TLS, ingress rate limits and an authenticated reverse proxy or its key middleware. The authenticated Senda server function validates exact input, chain, block identity format, expiry, venue allowlist, token path, amount conservation, slippage, assumed gas and ranking. This validates response structure and math; it does not independently verify the RPC block or quote. No financial signing, auto-routing or bridge implied. Gas is estimated, excluding approvals; WETH output may be compared net of assumed ETH gas, other outputs gross. Production integration needs actual deployed service, verified live quote, full Senda build, frontend test and independent EVM execution review. No mainnet transaction was performed.

Run node --test scripts/cyber-dex.test.mjs for local fixtures; fixture tests are not network evidence.

## Agent service gateway
`cyber.compare` is a quote-only action with independent `cyber:quote` scope, subject to the existing PostgreSQL admission, quota and audit path. Existing credentials do not automatically gain this new scope. CLI: `node services/senda-gateway/bin/senda.mjs cyber USDC WETH 100000000 10000000000 50`. No signing or execution authority. The output uses the same validation as the Liquify panel.

Automatic gas estimates: enter `auto` (default) in the panel or use `cyber USDC WETH 100000000 auto 50` in the CLI. The upstream must identify `eth_gasPrice` as its source; explicit wei assumptions remain supported. The response still excludes approval gas and is not executable.
