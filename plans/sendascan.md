# SendaScan

One home for the chain reads. Do not call Solscan.

The API is /api/sendascan. The code is src/lib/senda-scan.ts.
It covers chain info, a block, a token's name and largest holders, an account's portfolio and recent movements, and a signature's fee and legs.

Use the RPC and the parsers that already exist. Do not rewrite the swap file. Do not invent a price, a holder, or a fill.
