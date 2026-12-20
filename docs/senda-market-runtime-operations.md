# SENDA Data: runtime operations

This opt-in read-only service uses finalized Solana RPC as its authoritative input. Set SENDA_SOLANA_WS_URL to an optional WSS endpoint for wake notifications; HTTP polling remains independent. Separate current head and historical backfill health is exposed by authenticated /v1/markets. Head health is not proof of complete market history: pending checkpoints and coverage must be inspected. Each page has a 45-second RPC budget; shutdown cancels the transport. Docker uses persistent /data and requires private HTTPS ingress when exposed beyond localhost. Configure the exact supported pool/mint registry, private RPC URL, and random >=32-character SENDA_DATA_TOKEN on the service host. Never expose the bearer token to browser clients.

## Local verification

From the repository root run `node --test apps/senda-trade/market-cycle.test.mjs apps/senda-trade/market-wake.test.mjs apps/senda-trade/market-service.test.mjs scripts/order-flow.test.mjs scripts/microstructure.test.mjs` with Node 22.16+ or Node 24. The HTTP integration test uses a real child process and temporary SQLite database, with deterministic RPC fixtures, localhost requests, restart and clean shutdown. It sends no external RPC or wallet requests. Real mainnet transaction fixtures, sustained throughput, archive coverage and deployment verification remain separate release gates.
