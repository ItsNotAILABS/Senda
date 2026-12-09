# SENDA Ventures V1 protocol
User specification: non-custodial Solana launchpad for GitHub and KIlN_git repositories, software, AI models and protocols. Project tokens are distinct from the SENDA ecosystem currency.

## Proof and launch state
DISCOVERED -> REPO_WRITE_PROOF -> ADMIN_VERIFIED -> TERMS_APPROVED -> MINT_FINALIZED -> REGISTRY_FINALIZED -> DISTRIBUTED -> MARKET_AVAILABLE. Any disputed, expired or revoked claim disables new issuance and new platform listings, not arbitrary transfers of existing SPL tokens.
Current implementation stops at REPO_WRITE_PROOF and separate unnamed devnet rehearsal. Proof is not admin authority, ownership of copyright, issuance permission or a durable exclusive claim.

### Signed proof
Public GitHub default branch head must be a single-parent commit containing .senda/venture.json. Claim sourceCommit is its parent SHA. The verifier rereads head after inspecting the pinned file. Claim JSON has version=1, network=devnet, provider=github, repositoryId (decimal string), repository (canonical owner/name), branch, sourceCommit, wallet (base58 Ed25519), termsHash (SHA256 hex), nonce (16-byte hex), issuedAt and expiresAt (milliseconds; <=24h), signature (64-byte hex).
Sign UTF-8 bytes of JSON.stringify(["SENDA_VENTURE_CLAIM_V1",network,provider,repositoryId,repository,branch,sourceCommit,wallet,termsHash,nonce,issuedAt,expiresAt]).
The developer commits the signed file with the signed source commit as its parent. A new head invalidates the proof; reverify before any future issuance. Server challenge issuance, durable nonce consumption, admin authorization and revocation records remain required. Do not ask developers for access tokens or keys. Future GitHub App/OAuth must validate authenticated repository admin permission and link it to the same wallet. KIlN_git adapter requires independently authenticated repository identity and signed head attestations; no assumed endpoint.

### Rights terms
Canonical digest covers name, symbol, license, rights type, plain-language rights text, decimals, fixed whole supply and allocations (basis points total 10000). SPL supply must fit unsigned 64-bit integer. Current allocations are intent only, not transfers or vesting. Access, governance and revenue are distinct rights, with actual enforcement and disclosures required. Revenue rights and capital raising can implicate securities laws even without equity. No assertion that a token transfers copyright or company shares.

### Registry (design, not deployed)
One canonical project PDA keyed by hash(provider, stable repo ID), mint-specific launch record keyed by mint. Store creator wallet, source commit hash, terms digest, proof digest, status, version and timestamps; prevent duplicates, bind mint authorities and issuance receipt, handle disputes via governed status transitions. Separate mutable current-source attestations from immutable issuance snapshot. Audit authority transitions and upgrade policy. Metadata should link immutable terms URI and registry; no token is official merely because its ticker matches.

### Settlement and tradability
Wallet funds rent and fees and signs. Mint fixed supply atomically with authority revocation where possible; reconcile exact supply, recipient allocations and authority state before listing. Direct distribution first; vesting, sales and curves require audited programs and applicable approvals. A standard SPL mint is transferable, not necessarily tradable via Jupiter/Raydium: require actual funded pool and fresh executable quote; never invent price, FDV, market cap or liquidity. Use existing Senda quote and wallet-signing guardrails. Disputes suspend platform endorsement rather than manipulate token markets.

### Revenue and access
USDC revenue splitter must only account for funds actually received. Define record-date/snapshot or checkpoint policy, holder transfers, eligibility, precision, dust, claims, double-claim protection and audit. Off-chain revenue requires independent reconciliation and contractual reporting. Access entitlement must verify current wallet ownership and token balance server-side, issue short-lived scoped grants, and handle revocation. Governance needs proposal rules, snapshot voting, quorum and execution authority; votes do not automatically modify Git. Model files remain off-chain. License rights and official branding stay distinct from fork rights.

### Release evidence
Proof verifier, terms validation and regression test source committed; no actual admin OAuth proof, KIlN_git integration, metadata, registry deployment, revenue splitter, access enforcement or sale/pool. Full tests and real devnet receipts required. Post-quantum envelope integration is future work; SPL transaction signatures remain Ed25519.
