# Required trade / payment safeguards

1. Verify wallet/network/mints/raw units and authenticated caller. Do not infer wallet signing authorization from user login, a connected address, a chat message, or a research-agent suggestion.
2. Never request or expose wallet private keys, Mnemonics or API credentials. Agents cannot sign without an explicit bounded and revocable wallet permission path.
3. Validate the exact message bytes plus signed owner and any required cosignatures, not just an unsigned JSON quote. Version and fee payer are checked.
4. Bind session, owner, mints, raw amount, user minimum, slippage ceiling, timestamp, requestId, provider and serialized message via a short-lived server-controlled HMAC.
5. Claim one requestId and signature atomically in real PostgreSQL before POST /execute; do not retry after 429, network timeout, missing status or ambiguous provider response.
6. Record provider result separately from Solana confirmation. Only chain-reconciled confirmed/finalized results can produce those receipt states; verify post/pre token account deltas for final settled amounts.
7. Run tests for expired quote, wrong wallet, modified message, missing required cosigner, network mismatch, insufficient SOL for fee/rent, missing minimum-out enforcement, DB failure, concurrency, duplicated submissions and provider timeout.
8. Keep execution flag OFF when CI, migration, provider or wallet evidence is missing. Treat provider/source failures as unavailable, never fake success.
