# SENDA Token and Ventures — release proposal

Status: PARTIAL. No token has been minted, listed, priced or sold by this change.

## Product
SENDA is the proposed network token. Ventures is the repository and software marketplace inside SENDA, not ownership of GitHub itself. Start with opt-in developer listings for software licenses, metered API credits and agent services. A public repository is not consent to issue a token. No automatic issuance, implied equity, royalties or claims on a developer's revenue. Trading is a distinct later gate.

The existing wallet-first USDC flows remain independent. Proposed SENDA uses: optional service purchases, API/compute credits (terms must define conversion and delivery), and transparent fee discounts. No promised returns or appreciation. Supply, allocations, ticker clearance, issuance jurisdiction and liquidity policy remain unapproved. Do not present the rehearsal supply as mainnet tokenomics.

## Devnet operator rehearsal
Use a dedicated test-only Solana CLI signer stored locally; never upload seed/keypair to GitHub or a chat. Fund it with devnet SOL. Set SENDA_DEVNET_KEYPAIR to its local path. With existing dependencies installed:

    node --test scripts/senda-ventures.test.mjs
    node scripts/launch-senda-devnet.mjs RECIPIENT_WALLET 1000000 /secure/new-rehearsal.json REHEARSE-DEVNET

The script only uses the official devnet endpoint and checks its genesis hash. It creates a standard SPL mint, creates the recipient ATA, mints the exact integer supply, then revokes mint authority in one transaction. No freeze authority. No mainnet path. Metadata and symbol are not yet published; the result is an unnamed rehearsal mint. An exclusive pending journal is created before broadcast. If confirmation fails, query the recorded signature and mint on devnet before retrying; never blindly remint. A finalized receipt is separate from the pending journal and includes signature and slot. Verify mint supply/authorities and recipient balance independently. This code requires runtime verification with funded devnet SOL.

## Marketplace progression
1. Public GitHub source discovery: stable repository ID, canonical coordinates, exact commit SHA, timestamp. Unverified consent and no mint/trading by default.
2. Maintainer proof: authenticated GitHub App with repository-specific admin/maintainer consent; signed wallet challenge bound to repository ID, commit and chain. Support revocation and ownership transfers.
3. Service listing: documented license, delivery SLA, refund terms, entitlement registry and audited execution receipt. Price in USDC initially; SENDA optional after review.
4. Token issuance only for approved issuers/rights, separately from discovery. Verified mint metadata, clear supply and authorities, buyer disclosure, and review of transfer/market restrictions.
5. Trade: supported venue quote, min output, expiry, eligibility, wallet signature, finalized chain confirmation, reconciled balance and receipt. No fictitious liquidity or price; no self-trading incentives. No repository stars-to-price formula.

## Mainnet gates
Confirm name/ticker and legal classification with qualified counsel, approvals for distribution and listing, treasury recipient and multisig policy, published supply/vesting and disclosures, audited metadata and supply/authority verification, independent security review, tested rollback/incident plan and explicit operator approval. Do not fund a liquidity pool or publish a sale without these prerequisites. Preserve existing production users and wallets.

## Reality ledger
- Existing Senda wallet and SPL libraries: code present in package.json and README, not recertified.
- Repository discovery module: PARTIAL, not yet routed or authenticated.
- Devnet launch: PARTIAL, script written; no transaction receipt.
- Mainnet mint, marketplace, owner verification, listings and trading: not implemented.

## Native Ventures desk — second pass
The existing /launch route retains the original LaunchDesk and adds VenturesDesk. Public GitHub discovery uses a server function; devnet mint inspection uses finalized RPC state; the browser rehearsal requires an injected wallet, explicit DEVNET ONLY consent, a cross-tab lock, rent/fee balance checks, verification of the signed message, and a local journal written before sending. Reconciliation checks finalized transaction credit to the intended wallet and current fixed-supply authorities. The local journal is not a cross-device ledger; do not clear it before checking the signature. The UI has no public mainnet issuance or trading. Wallet/browser compatibility, full typecheck/build, real RPC execution, maintainer consent and public listing remain release gates.

Two isolated Node policy/discovery regression tests passed using local copies; full repository clone and RPC were blocked by DNS. This is not end-to-end certification.
