# Bearer Protocol 1.1

Amendment to Bearer Protocol v1.0 (2026-12-02). v1.0 stays the December text. Where they disagree, this file wins for the Senda desk.

## What v1.0 got wrong for this desk

v1.0 said the Senda ticket was specified and not built. That is outdated. The phone makes the key. The code after the hash is the claim. The server does not receive it.

v1.0 used a calendar-month epoch and denominations $1, $5, $10, $20, $50, and $100. This mint does not. The epoch is seven days. The denominations are $1, $5, $10, $25, and $100.

The 162-byte Sendapay slip is still not built. A wrap that calls a ticket, a note, and a payment into one bearer is not built.

## Bearer

Possession of the secret is the claim. Passing the code is not a transaction. Funding, paying part, splitting a new code, and sending the rest out are transactions. The chain shows addresses. It does not show a name. The transfer that funded the parent is not hidden.

A line is three shares. Any two open the key. One cannot. This phone keeps the share tied to the wallet. The other two are shown once and are not stored. Lose two and the value is gone.

A timelock, where a ticket has one, is enforced by the app. The key itself can still spend. That is not a vault.

senda_ticket is the 10 basis point rule and the first claim, as source. BearerTicket is that rule for an ERC-20. This desk does not deploy a second one by writing this file. Live Solana USDC stays on the key.

## Chaum note

This is David Chaum's blind signature. It is not a bearer, and it is not a confidential token transfer.

1. The phone picks a serial and a blinding factor.
2. It sends the blinded number. The mint never sees the serial.
3. The mint signs with RSA, public exponent 65537, only if the Coffer pool can back another note of that denomination. An empty pool refuses. Nothing unbacked is issued.
4. The phone removes the blind.
5. A spend writes the SHA-512 of the serial. An older SHA-256 mark still blocks a second spend. A second spend is refused. A note from another week is expired and nothing is spent.

The book stores spent hashes, issued counts, and redeemed counts. It refuses a field that names a wallet, a payer, a receiver, or an address.

## What is not this protocol

Schumann coherence, 7.83 hertz times phi, is a clock in the organism work. It does not sign a note.

A crypto envelope is a link that opens one product: Revolut, a USDC address, a PreStock, or Cover. Making the link does not move money. It is not a blind signature.

Cover's hedge is a sell of the token the wallet already holds. There is no listed put and no premium. Life cover does not move USDC. A written cover is a contract. It is not a licensed policy.

Devnet is one tab: the wallet, the drill, and the check. None of those spend the mainnet wallet.
