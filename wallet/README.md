# Senda Wallet

This folder is the wallet. The desk calls it. The desk does not replace it.

The key stays on the phone. Python admits the message (`py/senda_wallet`). Go checks the same bytes (`go/sendawallet`). The phone signs only after both agree.

Connecting Phantom, Solflare, Backpack, OKX, Trust, or Coinbase is not in this folder. That list already works in the desk. Do not rewrite it.

A payment that one node still calls processed is not left there. Go asks a second node (`go/sendaagg`). Python picks one face (`py/senda_agg`). Processed becomes confirmed only when a node returned the transaction with no error.

A trade a person places on the desk is 0.10% on a market buy and 0.05% when it rests. A trade the agent creates is 0.02%. Python and Go both say 2 bps. The desk charges that 2 bps. It does not charge it on a trade the person placed.

The wallet is separate so a later on-chain program can be deployed without shipping the whole desk. The treasury key on this machine has no SOL, so that program is not launched from here.
