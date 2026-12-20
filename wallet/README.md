# Senda Wallet

This folder is the wallet. The desk calls it. The desk does not replace it.

The key stays on the phone. Python admits the message (`py/senda_wallet`). Go checks the same bytes (`go/sendawallet`). The phone signs only after both agree.

Connecting Phantom, Solflare, Backpack, OKX, Trust, or Coinbase is not in this folder. That list already works in the desk. Do not rewrite it.

A payment that one node still calls processed is not left there. Go asks a second node (`go/sendaagg`). Python picks one face (`py/senda_agg`). Processed becomes confirmed only when a node returned the transaction with no error.

The treasury key on this machine has no SOL. The program is not launched from here.
