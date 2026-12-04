# Gap Audit — Do we have what the Payments Rail article published?
Date: 2026-12-04 · Auditor: Auro · Sources: article draft on disk, Sendapay checkpoints (RAILS, LATAM, AGENT-CORRIDORS, DEFINITION), ShopStream RESULTS.md, MEMORY.md, live-door probes attempted this run (egress timed out, doors unverifiable from this host — recorded as unverifiable, not as down)

Article audited: "The Payments Rail Won the Month: Samsung, Zelle and Stripe Land on Solana While Stablecoin Supply Falls" (Medinatech Journal, 2026-12-04, 1,555 words, 36/36 verification)

## Verdict
We have the Solana settlement core the article celebrates. We do not have the distribution and fiat doors the article is actually about. The article did not overclaim Senda (BlindPay labeled gated, bearer slip labeled specified-not-built), but the product gap it exposes is real and is concentrated in ONE place: fiat in/out through licensed providers. Every provider in our own registry reads configured:false.

## Claim by claim

### 1. Samsung Wallet Stablecoin Account — USDC buy/hold/send/receive in the phone wallet, bank out to 60+ countries, 82M US Galaxy devices
- OURS: NO. No Samsung Wallet integration, no presence inside any phone-native wallet. Senda is a web app the user opens and connects Phantom to.
- PARTIAL ANALOGUE: USDC send/receive wallet-to-wallet in Senda/Sendapay, $0 platform fee, user signs. That is the send leg only, inside our door, not theirs.
- GAP TYPE: Distribution (theirs) + bank-out (see 4). Not closable by code alone; Samsung partnership is a business gate.

### 2. Zelle / ZelleUSD — $1.25M confidential transfer demonstrated, international launch planned on Solana
- OURS: NO Zelle integration, no ZelleUSD, no confidential stablecoin issued by us.
- PARTIAL ANALOGUE: ShopStream bearer tickets + blind-note Incognito rail (Rounds 209-215, 219-220, live in v1.190-v1.192) give unlinkable value transfer off-chain. Sendapay bearer slip profile: specified in Bearer Protocol v1.0 (2026-12-02), NOT built.
- GAP TYPE: Product (confidential transfer in Senda itself) + partnership (Zelle). The ShopStream analogue is real and live; the Senda version is paper.

### 3. Stripe Global Payouts on Solana — US businesses pay USDC/OUSD to wallets in 160+ markets
- OURS: NO. No Stripe Global Payouts integration. Stripe touches us in two other places only: (a) Sendapay cards bridge on Stripe Issuing, flag OFF, test mode, awaiting Stripe KYB + Issuing enablement + LLC + live keys; (b) ShopStream Stripe webhook secret lost 2026-11-23, re-arm needs his paste. ShopStream health record: stripe_configured:false.
- GAP TYPE: Provider activation (his gates: KYB, LLC, keys), then integration work.

### 4. Bank payouts generally — the article's 60-country (Samsung) and 160-market (Stripe) numbers
- OURS: ENGINE BUILT, NOTHING LIT. Sendapay rails module shipped v1.23.0 (2026-11-24): registry, quotes, orders lifecycle (created > awaiting_deposit > deposited > converting > payout_pending > paid_out), destinations (ACH, IBAN, CLABE, Pix, card token, cash pickup shapes), API+SDK+MCP parity, beta live proof 13/13.
- Registry as built and still standing in the definition record: 22 providers researched, ALL configured:false, integrated:false. Corridors registry: 6 corridors (us-mx, mx-mx, us-gt, us-sv, us-br, +1), corridor service live on v1.26.0 pin in its day, FX labeled INDICATIVE only, live FX requests refused by design.
- BlindPay: staged flow built, not configured. No credentials, no KYB, ZERO bank payouts ever executed or verified. That sentence is the whole gap.
- Bridge: inquiry packet approved as a draft, NEVER SENT (Bridge rejects Outlook addresses; inbox choice is his). Bridge API client exists in ShopStream Lab, fixture-proven against a mock only. Live webhook probe: 501 bridge_webhook_not_configured — no Bridge account exists.
- LI.FI (cross-chain leg of sends engine): key_required to this day.
- GAP TYPE: His gates first (provider signup, KYB/entity/LLC, keys, Bridge inbox), code second (first real provider integration, status mapping is null for every registry entry until then).

### 5. Visa / USDPT settlement on VisaNet
- OURS: NO. Nothing on VisaNet, no settlement-asset issuance. Not a near-term analogue; this is network-level infrastructure for card schemes.
- GAP TYPE: Out of scope honestly — named here so it is not silently omitted.

### 6. Solflare + MoneyGram Ramps — USDC to cash pickup in 170+ countries
- OURS: NO live cash pickup anywhere. Sendapay rails research (2026-11-24) found NO researched provider offering cash pickup; the destination kind exists in the contract with no provider behind it. ShopStream MoneyGram door: gated, not configured, no live cash-out (journal grounding record, v1.125.0 era, still standing).
- PARTIAL ANALOGUE: ShopStream Social Send P2P cashout board (Round 218, live v1.189): LP offers by rail (Venmo/Cash App/Zelle/Wise/PayPal etc.), intent state machine, claim stays holder's until fiat receipt confirmed. This is a P2P board, not a licensed cash network; ShopStream never touches the fiat.
- GAP TYPE: Provider (MoneyGram or equivalent) + keys/KYB.

### 7. Jupiter Mobile Universal Send — any Solana token in, recipient gets USDC on a supported chain, plus bank payouts via local networks
- OURS: PARTIAL, Solana-only. Jupiter swap in Senda/Sendapay (any token to USDC on Solana, 0.10% when fee wallet configured, simulate-first, Phantom signs). Cross-chain: sends engine quotes via Relay/DLN bridges (crypto-to-crypto), LI.FI key_required; no recipient-gets-USDC-on-another-chain product flow proven end to end. Bank payout leg: see 4 — none.
- GAP TYPE: Code (wire the sends engine path into a Universal-Send-shaped flow) + LI.FI key (his).

### 8. Polygon Open Money Stack to Solana — deposits by bank/card/cash/crypto, convert to USDC/USDT/PYUSD, pay out to bank or wallet, one integration
- OURS: This is the closest description of what Sendapay rails was DESIGNED to be, and the difference is exactly configured:false. Our registry covers the same provider field (Bridge, BlindPay, MoonPay, Transak, BVNK, Triple-A, Stripe Onramp, Kora, LI.FI + LatAm field incl. saf.money as researched entry). MoonPay is the only provider with a complete published off-ramp fee shape (1% bank to 4.5% card ranged); Transak off-ramp fees unverified; most others unpublished.
- On-ramp slots in ShopStream (Onramper/MoonPay/Transak key slots built, Round 76 era) have never registered configured keys.
- GAP TYPE: Activation, not architecture.

### 9. The network claims — Mainnet 1.0, 200ms slots, ~150ms Alpenglow finality, $85M November app revenue
- OURS: Not ours to have; we ride this network. Senda/Sendapay benefit automatically. No gap, no claim.

### 10. Stablecoin supply fell $1.81B in November ($14.61B to $12.80B)
- Market fact, not a product claim. It cuts against every product on the chain including ours. No gap to close; noted because the desk reported it and the user should see we track it.

## What we have that the giants in the article do not lead with (for balance, all proven)
- Non-custodial merchant register with signed verifiable receipts; protocol holds no funds, ever; no money-out scope in the API/MCP by construction.
- $0 fee USDC sends; 0.10% swaps; agent payments (Sendapay for Agents: first $500 settled free, then 0.25% recorded, liveCharging false, devnet proof 16/16).
- Bearer value with the money inside the QR (ShopStream tickets, live) — none of the November launches ship an offline bearer instrument.
- Own order books on devnet (Senda + Minutely CLOBs) — not wired into the Senda app's trade path (app trades Jupiter only); Sendapay has no book.

## The gap, ranked
1. FIAT OUT (bank payout) — engine done v1.23.0, 0 providers configured, 0 payouts executed. Blockers: provider signup + KYB/LLC (his), Bridge inbox choice (his), then first integration (mine).
2. FIAT IN (on-ramp) — slots and registry done, 0 keys configured. Same blockers.
3. CASH OUT — no provider offers it in our researched field; P2P board is the live substitute. Blocker: MoneyGram-class provider decision.
4. CROSS-CHAIN SEND as a product — engine quotes exist, LI.FI key missing, no end-to-end recipient flow. Blocker: key (his), wiring (mine).
5. CONFIDENTIAL TRANSFER IN SENDA — ShopStream has it live; Senda slip is spec-only. Blocker: mine to build.
6. DISTRIBUTION (Samsung/Zelle/Visa-class doors) — partnerships, not code. No action available to engineering today.

## Unverifiable this run
Live doors (senda.pocketnova.app, sendapay.pocketnova.app) timed out from this host (egress). All live-state claims above rest on the checkpoint/RESULTS records cited, latest money-stack audit 2026-12-03 (sendapay main 917f8e0 = v1.34.0 unchanged, 56 scopes / 175 routes, no ungated build candidate). A live-door re-probe is owed when egress answers.
