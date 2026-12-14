# Jupiter Swap V2 reference — verify again before every release

Official sources:
- https://dev.jup.ag/docs/swap/order-and-execute
- https://dev.jup.ag/api-reference/swap/order
- https://dev.jup.ag/api-reference/swap/execute
- https://github.com/jup-ag/agent-skills/tree/main/skills/integrating-jupiter
- https://solana.com/docs/rpc/http/getsignaturestatuses

**Use current docs, not memorized field names.** Different router modes and custom parameter combinations can return different transaction shapes. A no-taker order is a quote, not a signable transaction. A taker wallet order returns requestId + unsigned transaction when eligible. Wallet reviews and signs; /execute accepts signedTransaction + requestId. Provider Success is not independent on-chain finality. Reconcile the exact signature and token balance changes. /build is a different manual-instruction path; never feed a /build result to /execute.

Initial SENDA execution lane supports only v0 with owner as fee payer and valid required signatures. It may reject gasless, sponsored and complex router variants until audited. Slippage, fees and minimum received must be enforced, not only displayed. Transaction limits, platform provider keys, RPC sources and deadline are explicit. Order expiry is not chain expiry; treat blockhash expiration separately.
