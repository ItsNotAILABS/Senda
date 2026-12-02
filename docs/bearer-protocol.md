# The Bearer Protocol

## QR and Bearer Instruments for ShopStream, Sendapay Pay, and Senda

- **Version:** Bearer Protocol v1.0
- **Status:** Ratified house specification. Sections are labeled BUILT, BUILT-NOT-LIVE, or SPECIFIED-NOT-BUILT, and the label governs what any reader may claim about them. The consolidated status table is Section 13.
- **Date:** 2026-12-02
- **Lineage:** This document consolidates and supersedes, as a single reference, the ShopStream Ticket Protocol (TICKETS-PROTOCOL.md, sections 1 to 12, Rounds 159 to 215) and the Sendapay bearer token design of 2026-11-30. Where this document and an older source disagree, this document states the disagreement in Section 13.4 rather than hiding it.
- **Conformance language:** MUST and MUST NOT are requirements. SHOULD is a strong recommendation an implementation may depart from only with a recorded reason. MAY is an option the protocol permits.

---

## 1. Overview and design principles

### 1.1 What this protocol is

The Bearer Protocol defines digital cash for the house: instruments whose value is carried by the instrument itself, presented most often as a QR code, that change hands with no server in the middle and no blockchain transaction between holders. Whoever holds the instrument holds the value. That sentence is not a slogan in this protocol; it is the security model, the user experience, and the stated limit, all at once.

The protocol covers two families that share one root design and one set of doors:

1. **The ShopStream ticket family (Tier A, Tier B, Tier C).** A bearer instrument built on a fresh Solana keypair generated on the holder's device, funded by a real, chain-verified transaction, and expanded across Rounds 209 to 215 into denomination notes, an off-chain pay leg, blind-signed sovereign notes, bearer cards, printed notes, twin notes, and a notes vault (the QR Wallet). This family is built and, as of ShopStream v1.189.0 (2026-12-02), live.
2. **The Sendapay slip (Pay profile).** A compact issuer-signed claim, 162 bytes in its binary form, designed 2026-11-30 for the Sendapay Pay surface: an issuer signs a slip against its own wallet balance, the slip circulates by possession, and redemption is a single payout from the issuer. This profile is designed and audited. It is SPECIFIED-NOT-BUILT: no Sendapay protocol code implements it yet, and Section 13 labels it so everywhere it appears.

One protocol, two profiles, three surfaces (ShopStream, Sendapay Pay, Senda). Section 8 defines how the same instrument moves between them.

### 1.2 Design principles

**P1. Bearer semantics are literal.** Possession of the secret material is the claim. There is no account lookup, no identity check, and no recovery path standing between a holder and the value. Every surface that creates an instrument MUST state this before funding, in plain words, because the protocol will not soften it later.

**P2. The chain sits at the edges, never in the middle.** Solana appears where it is strong: funding an instrument (a signed transaction the registry verifies against the chain) and final settlement (a claim, sweep, or redemption payout). Between those edges, transfer is possession and payment is a signed statement or a physical handover. Creation of a keypair touches nothing. A handover writes nothing. A Tier A off-chain payment writes a registry record and no chain transaction. A Tier B handover writes no record anywhere.

**P3. Nothing unbacked exists.** No instrument in this protocol is minted into existence by a button, an admin key, or an issuer's say-so inside the ShopStream family. A Tier A ticket registers only after the Worker verifies its funding transaction against the chain. A Tier B note is blind-signed only against a real debit of funded principal, ticket-backed or Coffer-backed. The one exception in shape, not in spirit, is the Sendapay slip: it is backed by the issuer's own wallet balance, checked at issuance, and Section 7.4 states exactly how that backing is weaker than a funded ticket account and what the slip must print about it.

**P4. Non-custodial, always.** The house never holds a user's funds, never holds a ticket secret, and never signs for a user. Funds for a Tier A ticket sit on the ticket's own account, controlled by whoever holds its secret. The registry is an index, never the source of truth, and it never receives a secret. Sendapay's standing doctrine carries over unchanged: the protocol builds unsigned material and verifies signatures; it holds no key and signs nothing; and there is no money-out scope in the Sendapay API, in this protocol or any other. Redemption payouts under the Pay profile are built unsigned and signed by the issuer's own wallet, exactly like every other Sendapay settlement.

**P5. Privacy by construction, labeled honestly.** Privacy in this protocol is a property of what is stored, not a promise about what is promised. Each tier states precisely what records exist when it is used (Section 10). Tier A payments are private from the public chain and visible to the registry operator; the copy says so. Tier B removes the operator from the payment record entirely: the data that could link an issuance to a spend is never stored. No surface in this protocol may use the word anonymous. The approved words are the true ones: private from the public chain (Tier A), private from the house's payment records as well (Tier B), and, for the Sendapay slip, unrecorded in the middle (transfers leave no record at all; issuance and redemption are the issuer's own records).

**P6. One principal, spent once, across every rail.** However many doors an instrument has (chain claim, off-chain pay, melt), they all draw on the same principal, and every remaining-balance computation subtracts what has left by any door. A fully spent instrument is terminal on every door at once. This rule is the protocol's answer to double-spending inside its own system; Section 9 treats the harder cases (copies, races, offline acceptance) without decoration.

**P7. One signing door.** Wallet-attached actions ride the single Phantom grant door of Round 208 (Section 8.3). No surface adds a per-act wallet signature of its own where the grant can speak. The three honest exceptions are fixed and named: funding always takes the funder's per-transaction signature, because a grant is message authentication and cannot move value; the bearer proof itself is the instrument's own key, not a wallet; and surfaces verified by a different server (the Lab's certificates and handles) keep their per-act signatures, because a Worker grant cannot speak for that server.

**P8. Presentations are not instruments.** A bearer card, a printed note, and a twin note are presentations of an underlying ticket. They create no new instrument, no new registry, and no new claim path. This rule is what keeps the family one system instead of five, and any future presentation MUST be specified as a presentation or not at all.

**P9. Honest labels are part of the protocol.** Built is not live, devnet is not mainnet, app-enforced is not cryptographic, and a design is not a product. Every claim a surface makes about an instrument MUST match the status table in Section 13. Where a limit exists (a timelock the app enforces but the key does not, a spent-set kept in serverless KV, issuer keys held in the registry store in this build), the limit is printed where the user meets it, not buried in a document like this one.

### 1.3 The two use-case groups

The architect's scope for this protocol, stated once and used throughout:

- **Group 1: physical and offline-style cash circulation.** Instruments that behave like cash: denominated, printed or shown as a QR, handed person to person with no network on either side, through as many hands as they travel, with the chain appearing only when value enters the system (funding) and when a holder finally cashes out (redemption). Sections 4, 6.3, 6.4, and the printed and twin presentations serve this group.
- **Group 2: the bearer wallet for confidential digital payments.** Private balances held as bearer notes on Solana-backed rails, used for payroll, supplier payments, private DeFi positions, and institutional flows, where the requirement is not paper but confidentiality: balances and payments that no public ledger and, at Tier B, no house record can reconstruct. Section 7 serves this group.

The groups share instruments. A note printed for Group 1 and a note held in the QR Wallet for Group 2 are the same Tier B token; what differs is the presentation and the flow around it.

---

## 2. Terminology

- **Instrument.** Any value-bearing artifact of this protocol: a ticket, a sovereign note, or a Sendapay slip.
- **Ticket (Tier A).** A bearer instrument whose backing is a funded Solana account controlled by a fresh keypair. The keypair's secret is the claim.
- **Claim link.** The URL whose fragment carries the ticket secret: `<app origin><app path>#t=<base58 secret>`, plus optional display metadata (Section 4.1). The QR code on a ticket is the claim link, verbatim.
- **Ticket code / note number.** The ticket's public key, grouped in fours for humans. It identifies an instrument for support and verification. It cannot redeem anything.
- **Registry.** The Worker-side index of tickets and notes (Cloudflare KV in the current build). It verifies funding against the chain before accepting a registration, records claims, payments, and melts, and never receives or stores a secret.
- **Pay leg.** The Tier A off-chain payment rail of Round 209: a ticket key signs a canonical statement; the registry records the payment against the ticket's principal; no chain transaction exists.
- **Sovereign note (Tier B).** A Chaumian ecash token: a random serial number plus the issuer's RSA blind signature over the note's canonical digest, for one denomination and one epoch. Also called an eticket in the code and endpoints.
- **Epoch.** A calendar month. Each denomination has one issuer keypair per epoch. Notes are issued for the next month and are spendable until that month ends.
- **Melt.** Redeeming a sovereign note: the note is verified, marked spent, and its value lands as credit on a destination ticket (or, in the reissue flow, as an anonymous reissue credit).
- **Tier C / Coffer backing.** Issuance of Tier B notes whose debit draws on the owner's Coffer private wallet ledger instead of a single ticket. The wallet is the budget; the owner funds it and caps it; the Pay surface never names it.
- **QR Wallet / notes vault.** The holder application for Tier B notes inside the ShopStream Wallet door: Deposit, Hold, Send, built in Round 215.
- **Bearer card.** The digital card presentation of a ticket (Round 212).
- **Printed note.** The paper presentation of a ticket (Round 213).
- **Twin note.** The two-piece presentation of a ticket (Round 214): a note piece carrying the AES-GCM-encrypted secret, and a key card carrying the key. Neither piece redeems alone.
- **Grant.** The Round 208 authorization: one Phantom signMessage, verified by the Worker, yielding a 12-hour token under which wallet-attached actions proceed without further signatures.
- **Slip (Pay profile).** The Sendapay bearer claim: a 162-byte signed binary payload issued against an issuer wallet, circulating by possession, redeemable once with that issuer. SPECIFIED-NOT-BUILT.
- **Holder.** Whoever currently possesses the instrument's secret material. The protocol does not distinguish holder from owner; that is the point of a bearer instrument.
- **Edges.** The moments the chain is touched: funding at entry, claim or payout at exit.

---

## 3. Instrument model

### 3.1 The Tier A ticket object

A ticket is created on the creator's device. Creation generates a fresh Solana keypair locally; the secret never leaves the device except inside a claim link the creator chooses to share. Creation and funding are distinct steps: an unfunded ticket is a link to an empty account and is worth nothing.

Fields of a ticket record. Device-side fields live only in the holder app's local store; registry fields live in the Worker registry. The registry NEVER holds secret material, and a conforming implementation MUST keep the two sets disjoint.

| Field | Side | Meaning |
|---|---|---|
| `pubkey` | both | The ticket account's public key. Its grouped form is the ticket code / note number. |
| `secret58` | device only | The base58 secret key. The claim itself. Never transmitted, never registered. |
| `mint` | both | The funded asset: null for SOL, otherwise the token mint. |
| `symbol`, `decimals` | device | Display identity of the asset. |
| `amount`, `amountRaw` | both | The funded principal. Registry amounts derive from the chain-verified funding transaction, not from the creator's say-so. |
| `kind` | both | One of the kinds in Section 3.3. |
| `claimAmount(Raw)` | both | For `partial`, the per-claim maximum. |
| `unlockAt` | both | For `timelock`, the app-enforced unlock time (unix seconds). |
| `batchId`, `batchIndex`, `batchCount` | device | For `split`, the set identity and this piece's position. |
| `memo` | both | Optional display text, at most 120 characters. |
| `fundedSig` | both | The funding transaction signature, verified by the registry before registration. |
| `claims[]` | registry | Chain claims and sweeps recorded against the ticket. |
| `payments[]` | registry | Off-chain pay leg records: receiver pubkey, amount in base units, time. |
| `paid_base` | registry | Total principal paid out on the pay leg. Subtracted by every rail's remaining math. |
| `credited_base` | registry | Principal credited by Tier B melts into this ticket. Spends on the pay leg exactly like funded principal; the chain claim rail stays bounded by chain-verified funding (Section 6.5). |
| `eticket_credits[]` | registry | Melt credit entries: amount and time only. |
| `spentOffchain` | device mirror | Set when the pay leg has consumed the full principal. |
| `giftSku`, `cardOrder`, `cardPending`, `cardPaid` | device | Gift and card-rail fulfillment state (Section 6.8). |
| `printedAt` | device only | The PRINTED label of Round 213. A device-local fact, not a protocol state (Section 3.5). |
| `twin`, `twinBlob`, `twinKey` | device only | Twin presentation material (Section 4.4). The registry learns exactly one twin fact, below. |
| `locked` | registry | True for a twin note. The only twin fact the registry holds; the public view returns it so a verifier sees the locked state honestly. |
| `vaultDeposit`, `vaultBacking` | device | Set when the ticket is a QR Wallet deposit backing ticket (Section 7). |

### 3.2 The Tier B sovereign note object

A sovereign note is a pair held by the holder and nothing else:

| Field | Meaning |
|---|---|
| `serial` | 32 random bytes, generated by the holder's device, rendered as 64 hex characters in the vault record. The note's identity at spend time. |
| `signature` | The issuer's RSA signature over the canonical digest, unblinded on the holder's device. |
| `denom` | The denomination class, one of the Section 3.4 set. The value is named by the signing key, not by a field anyone can edit. |
| `epoch` | The expiry month the signing key belongs to. |
| `at`, `via` | Device bookkeeping in the vault record only (acquisition time; deposit, handover, or reissue). Never transmitted. |

The canonical digest is `SHA-256("shopstream-eticket:v1:<denom>:<epoch>:<serial>")`, treated as a BigInt for the RSA operations. Signatures are RSASSA-PKCS1-v1_5 with a 2048-bit modulus and public exponent 65537, one issuer keypair per denomination per epoch. Because the key names the value and the expiry, a holder cannot smuggle a different amount or a later expiry inside a blinded request; the two classic blinding attacks are closed by construction.

The registry's complete Tier B storage is fixed and exhaustive (Section 5.4). Anything not on that list MUST NOT be stored.

### 3.3 Kinds

Tier A kinds, all BUILT (Round 159, expanded since):

- **standard.** One claim of the full remaining principal.
- **partial.** Repeat claims, each capped at a fixed per-claim maximum, until the balance is gone.
- **timelock.** Claims open at an unlock time. The lock is app-enforced, not cryptographic: the secret is a full Solana key and another tool can spend it early. Every surface offering this kind MUST carry that sentence. A timelock ticket is a scheduled gift, not a vault.
- **split.** One total divided across a set of tickets, each with its own keypair and its own claim link. Each piece is its own instrument; twin encryption, where chosen, is applied per piece.
- **gift.** A standard ticket created from a preset, built for handing over. Includes the card rail: the store funds the ticket from a card settlement, so a buyer with no crypto can give one. The card rail's checkout leg depends on the store's Stripe keys being configured, a standing gate outside this protocol; the Phantom-funded gift leg has no such dependency.

Presentations (BUILT, Rounds 212 to 214; presentations, not kinds, per principle P8):

- **Bearer card.** The ticket wearing a digital card face: brand, asset identity, amount headline, claim QR, card number (the first 16 characters of the pubkey, grouped by four), kind code, and a cardholder line that reads BEARER. The face renders only while the ticket is funded and unredeemed, and renders on-device only (Section 4.5).
- **Printed note.** The ticket on paper (Section 4.5).
- **Twin note.** The ticket as two pieces (Section 4.4).

The QR Wallet (Round 215) is a holder for Tier B notes, not a kind.

### 3.4 Denominations

The denomination set is fixed for notes intended to circulate as cash: **$1, $5, $10, $20, $50, $100** in USDC, with **$25** additionally present on the gift shelf. In base units, $1 is 1,000,000 and $100 is 100,000,000.

- For Tier A, a denomination is a creation preset on the single create flow, not an instrument class. Custom amounts remain available for tickets generally.
- For Tier B, denominations are exhaustive: a sovereign note exists only at a denomination, because the denomination is its signing key.
- SPECIFIED HERE as a protocol choice: instruments intended for physical circulation (printed notes, twin notes, gift cards) SHOULD be issued at a set denomination. Custom-amount tickets are supported by the machinery but do not behave like cash in a receiver's hand, and the print flow already prints the exact funded amount when a custom amount is used, so the receiver is never misled.

### 3.5 States and the state machine

The protocol distinguishes protocol states (facts the registry and chain agree on) from device labels (facts only a holder's device knows). PRINTED is a label. LOCKED is a presentation condition of a twin, visible in the public view, that does not change the underlying ticket's protocol state.

Protocol states for a Tier A ticket:

- **created.** The keypair exists on a device. No funding verified. Worth nothing. Not yet in the registry.
- **funded (held).** Funding verified against the chain and registered. The instrument is live and transferable. This is the state the card and print live-gates test (funded, and not redeemed, and not spent off-chain).
- **partially claimed.** One or more chain claims below the full principal have landed. The remainder stays claimable under the same link.
- **partially paid.** One or more pay leg payments have been recorded below the full principal. The remainder stays on the same ticket under the same link; this is the change-making state (Section 6.6).
- **spent.** Claimed plus paid has reached the principal. Terminal. Both the claim door and the pay door refuse the instrument (the pay door answers 409; the claim door refuses spent principal).
- **redeemed.** The principal has been swept out on the chain claim rail in full. Terminal.
- **expired.** Not a Tier A state. Tier A tickets carry no protocol expiry; a timelock's unlock time gates the start of claimability, not its end. Expiry belongs to Tier B (epoch end) and to the Sendapay slip (its required expiry field), and any document or surface that shows a Tier A ticket as expiring is wrong.

Protocol states for a Tier B note:

- **issued (held).** The holder possesses serial and unblinded signature. The registry holds no record of the note's existence beyond aggregate counters.
- **melted.** The note has been presented, verified, marked spent, and its value credited. Terminal for the note; the value continues on the destination ticket.
- **reissue-credit pending.** An intermediate state of the value, not of a note: a melt has written an anonymous credit (Section 6.10) that no new note has yet claimed. The credit expires 30 days after the melt, and unclaimed value retires with it.
- **expired.** The note's epoch month has ended. Melt refuses it (422, token_expired). Terminal.
- **double-spent (refused).** A second presentation of a melted serial is refused (409, double_spend). This is a refusal, not a state the value can occupy.

States for the Sendapay slip (SPECIFIED-NOT-BUILT): **issued**, **redeemed** (the registry hash flips, atomically and finally), **void** (the issuer kills an unredeemed slip, with the reason recorded), **expired** (past its expiry; unredeemed value returns to the issuer's free balance). The issuer status door answers exactly five states for a claim id hash: good, redeemed, void, expired, unknown.

The full transition table is Appendix B.

---

## 4. The QR payload format

### 4.1 The claim link (Tier A)

```
<app origin><app path>#t=<base58(secret key, 64 bytes)>
    [&kind=<kind>] [&asset=<mint or symbol>] [&claim=<amount per claim>]
    [&unlock=<unix seconds>] [&memo=<text, at most 120 chars>] [&set=<i>/<n>]
```

Rules:

- The secret rides ONLY in the URL fragment. Browsers never send a fragment to a server, and this protocol never does either: no server, registry, or analytics endpoint ever receives it. A conforming app reads the fragment locally and clears it from the address bar (history.replaceState) before doing anything else.
- The QR code on a ticket, a bearer card, or a printed note is the claim link, verbatim. There is no shortened, wrapped, or server-resolved form. A QR that needs a server to resolve is not a payload under this protocol.
- The optional parameters are display hints for the claim sheet, not authority. The claim sheet re-reads the ticket's real state from the chain and the registry and shows that. A link whose metadata disagrees with the chain loses; the chain and registry win silently.
- The ticket code (the pubkey, grouped in fours) MAY be printed or shown beside the QR. It identifies the instrument and cannot redeem it.

### 4.2 What a scanner learns, and what only the holder knows

Scanning a claim link gives the scanner the secret itself. That is the design: the QR is the money, and a scanner who completes a scan is, from that moment, also a holder. Section 9.3 treats the consequences (print copying, shoulder surfing, retained copies) without pretending they away.

What a scanner does NOT learn from the payload: who created the ticket, who held it before, or what it has been spent on. The payload carries no history. The public view (by pubkey) shows current state: funded or not, remaining principal, kind, locked or not. History of payments on the pay leg is visible in the registry's public view as pubkey-to-pubkey records; that is Tier A's stated privacy boundary (Section 10).

For Tier B, the equivalent discipline is stronger. A handover payload (Section 4.3) carries the note itself, and a scanner who imports it holds the value; but no server is involved in the handover at all, and validity is decided only at melt.

### 4.3 The handover and reissue links (Tier B)

```
handover:  <app origin><app path>#n=<denom>.<epoch>.<serial>.<signature, base64url>
reissue:   <app origin><app path>#r=<code>&denom=<denomination>
```

- Both ride only in fragments, are read locally, and are cleared from the address bar first, exactly as the claim link is.
- Handover is a pure device-to-device act. Building, parsing, and importing a handover link makes ZERO network calls; this is pinned in the Round 215 suite by a source census and a fetch-counting run, and the Worker has no handover door at all (a POST to one answers 404).
- The reissue code is a device-generated 32-byte secret rendered as hex. Only its hash ever reaches a server (Section 6.10).

### 4.4 The twin links

```
note:  <app origin><app path>#tw=<blob>
         [&kind=<kind>] [&asset=<mint or symbol>] [&claim=<amount per claim>]
         [&unlock=<unix seconds>] [&memo=<text, at most 120 chars>] [&set=<i>/<n>]
         &pub=<ticket pubkey>
key:   <app origin><app path>#tk=<base64url(raw 32-byte key)>&pub=<ticket pubkey>

blob = base64url( 0x01 || IV (12 bytes) || AES-GCM ciphertext
                  of the UTF-8 base58 secret string )
```

- The note link contains no raw secret, by construction: its payload is ciphertext. The `pub=` parameter lets the claim flow prove a decrypted secret belongs to this note before trusting any chain read.
- The key link carries the key and the note number, and NEVER the amount. A key alone cannot identify a balance beyond the ticket's public id, and the key card's face shows the note number only.
- Neither fragment is ever sent to a server, and no server ever sees the pair together. The registry learns only `locked: true` at registration.

### 4.5 Print rules for physical notes

Printed notes are BUILT (Round 213) under these rules, which are normative for any future print surface:

1. **On-device only.** The sheet is composed on the holder's device from the local record. No server receives the secret to draw a print. The same rule binds the bearer card's saved and shared images.
2. **Live value only.** The live sheet renders only while the ticket is funded and unredeemed. An unfunded or drained ticket never prints a live QR.
3. **High error correction, real size.** The printed QR renders the claim link verbatim at error correction level H with a real quiet zone (margin 4), at 512px source width, displayed at 38mm square on the sheet, above the design floor of 32mm. Print is the hostile environment for QR codes; the protocol spends its error-correction budget there.
4. **The test scan gate.** Before the print step unlocks, the flow requires a test scan: the app's scanner must read a test print and resolve it to this ticket, while the ticket is live, and the scanned secret must equal this ticket's secret. A failed, wrong, or stale test scan refuses the print. There is no override.
5. **The warning is part of the note.** The sheet prints, verbatim in substance: this paper is the money; anyone who scans this code can take the value; a copy of this paper is a copy of the money; if you lose this paper, the money is gone. It also prints care guidance and the check line: the print-time amount, and the instruction to check before accepting, because partial spends after printing change what remains.
6. **The note number is printed** (the grouped pubkey) so anyone can verify the note's public state, funded, partially spent, redeemed, or not funded, and its remaining amount, without spending it. Verification reads public state only and offers no claim action.
7. **PRINTED is a device label.** After printing, the creator's device marks its record PRINTED. The paper and any device copy are equally live; the label changes no protocol state and appears nowhere on any server.
8. **Twin separation.** Twin pieces never print on the same sheet or in the same print job. Each piece prints alone, through its own deliberate print action. The key card's printed face shows the note number it opens and never the value.

### 4.6 The Sendapay slip payload (SPECIFIED-NOT-BUILT)

The Pay profile's payload is a single canonical binary claim, signed once by its issuer:

| Field | Bytes | Meaning |
|---|---|---|
| Version and kind | 2 | What the payload is. |
| Token mint | 32 | The mint itself, never a symbol, so the token is unambiguous across networks. |
| Amount | 8 | Base units, exact integer math, no floats, no silent rounding. |
| Claim id | 16 | From a secure random source, the same id discipline as Sendapay's payment challenge system. |
| Issuer | 32 | The public key of the wallet that issued and backs the slip. |
| Issued at | 4 | Unix time. |
| Expires at | 4 | Unix time. Expiry is required; a bearer slip always has a life. |
| Signature | 64 | The issuer's Ed25519 signature over every preceding byte. |
| **Total** | **162** | |

- At error correction level M (the level the pay pages already render), a version 10 QR holds about 213 bytes and a version 20 about 666 bytes. The 162-byte binary form fits a version 10 code with room to spare; as base64url text it is 216 characters and still fits the same coarse code. The human-readable JSON form runs 450 to 550 characters: it is the copy-and-paste form, not the QR form. The same signed bytes ride the QR, the pasted string, and the payment link.
- Verification uses the dependency-free Ed25519 verifier the house already ships, running identically in Node, in a Worker, and in a browser. Anyone holding a slip can verify it offline, with no account and no server.
- Deliberately excluded: endorsement chains (each hop adds about 96 bytes and stops scanning well; endorsement is an optional mode, Section 6.11, not part of the base payload), images inside the code, and animated multi-frame codes. A slip MUST work as a screenshot and as a printout.
- The slip prints its bound on its face: it names its issuer and states it is redeemable with that issuer, the way a gift card is redeemable with its shop. It is not a deposit and it is not insured, and the copy says so.

---

## 5. Cryptographic core

### 5.1 Keys and secrets

- **Tier A ticket keypair.** A fresh Solana (Ed25519) keypair per ticket, generated on the creator's device. The secret is the claim. Entropy is the device keypair generator's; no seed phrase, password, or human-chosen material is involved at any point.
- **Instrument signatures.** The ticket's own key signs claims and pay leg statements. The claimant's wallet never signs a claim; the destination is just an address.
- **Wallet signatures.** Phantom signs exactly two classes of thing in this protocol: funding transactions (per-transaction, always), and the one grant message (Section 8.3). Nothing else asks a wallet to sign.

### 5.2 Canonical statements

All signed statements in this protocol are versioned, colon-delimited, and byte-exact between the app and the Worker. A verifier MUST reject a statement that differs in any byte.

- Pay leg: `shopstream-ticket-pay:v1:<ticket pubkey>:<to pubkey>:<amount_base>:<timestamp>` (timestamp in unix milliseconds; 5-minute acceptance window; replay of the same statement is idempotent, returning the recorded result without a second debit).
- Tier B ticket-backed issuance: `shopstream-eticket-issue:v1:<ticket pubkey>:<denom>:<epoch>:<timestamp>` (same window and idempotency discipline; because RSA signing is deterministic, a replay re-returns the same blind signature without a second debit).
- Grant: `shopstream-grant:v1:<wallet>:<nonce>` (nonce single-use, 10-minute window; Section 8.3).

### 5.3 Hash commitments

- **Tier B digest.** `SHA-256("shopstream-eticket:v1:<denom>:<epoch>:<serial>")`. The serial is 32 random bytes from the holder's device.
- **Spent guard.** The registry stores `eticket:spent:<sha256>` where the hash input is the domain-separated string `"…spent:v1:<denom>:<epoch>:<serial>"` per the Round 210 record. The serial itself is never stored, in the clear or otherwise, and the hash input's domain separation keeps spent hashes from colliding with any other hash use in the system.
- **Reissue credit hash.** `SHA-256("shopstream-eticket-reissue:v1:<code>")`. The code never reaches a server; only this hash keys the credit record.
- **Sendapay slip registry.** At issuance the registry records the HASH of the claim id, the amount, the token, and the expiry. The slip itself is never stored. (SPECIFIED-NOT-BUILT.)

### 5.4 Blind signatures and unlinkability (Tier B)

Tier B is Chaumian ecash over RSA blind signatures (Chaum, 1982), implemented with BigInt arithmetic in the Worker.

The unlinkability argument, stated as the protocol's load-bearing claim:

1. At issuance, the holder picks the serial, hashes the canonical digest, and blinds it with a random factor. The issuer sees only the blinded value, signs it, and returns the blind signature. The blinded value is never stored, anywhere, by anyone.
2. The holder unblinds locally. The resulting signature is over a digest the issuer has never seen in the clear.
3. At melt, the holder presents the serial and the unblinded signature. The issuer verifies against the denomination key. Verification proves the note is genuine; it cannot connect the note to its issuance, because no stored record contains a value present at both events.
4. The registry's Tier B storage is exhaustive and fixed: `eticket:key:<denom>:<epoch>` (issuer keypairs, the mint's own function), `eticket:spent:<hash>` records of exactly {denom, epoch, at}, `eticket:agg` per-denomination counters {issued, redeemed, outstanding_base, issued_ticket, issued_coffer}, and reissue credits of exactly {denom, epoch, at, expires_at} under a code hash. The test suites census these field sets exactly and grep the whole store for forbidden material (serials in the clear, blinded values, wallet addresses, pair fields) and fail if the census changes.
5. Therefore: what is stored cannot link an issuance to a spend. That is the guarantee, and its boundary is stated in Section 9.6: an operator watching live traffic can correlate timing, as with any online ecash system. The guarantee is about records, and the records are clean by construction and by test.

### 5.5 The twin construction

A twin note encrypts the ticket's base58 secret string (as UTF-8) under a fresh random 32-byte key using AES-GCM via WebCrypto, with a random 12-byte IV. The blob format is `0x01 || IV || ciphertext`, base64url-encoded. The key is random: never typed, never a password, never derived from anything a human knows. If WebCrypto AES-GCM is unavailable on the device, creation REFUSES; no weaker fallback exists and none may be added. AES-GCM's authentication tag makes a wrong key a clean refusal, never a wrong secret; the claim flow additionally requires the decrypted secret to derive the note's own pubkey before proceeding.

### 5.6 Signature requirements, summary

- Funding transactions: the funder's wallet signature, per transaction, no exceptions, no grant substitution.
- Claims: the ticket key's signature only.
- Pay leg statements: the ticket key's Ed25519 signature, verified against the ticket pubkey.
- Tier B issuance (ticket-backed): the backing ticket key's signature on the canonical issue statement.
- Tier B issuance (Coffer-backed): a live grant authenticates the owner; the debit is a ledger act under the owner's policy caps, with no Phantom prompt at issue time.
- Tier B melt and reissue: no signature from the presenter beyond possession of the note itself; the note's issuer signature is the credential.
- Sendapay slip: the issuer wallet's Ed25519 signature over the payload, made in the issuer's own wallet through the message-signing door. The Sendapay protocol itself signs nothing, ever.

---

## 6. Lifecycle protocols

Each flow is numbered. "Registry" means the Worker registry; "chain" means Solana. Unless a step says otherwise, amounts are integer base units.

### 6.1 Issue (Tier A)

1. The creator picks an asset, an amount (or a denomination preset, Section 3.4), and a kind, on the single create flow. There is exactly one create path; denominations, gifts, splits, and twins are options on it, never parallel flows.
2. For a twin, the flow first checks WebCrypto AES-GCM availability and refuses, creating nothing, if it is absent. The honest-limits copy for twins is shown before funding (Section 9.5).
3. The device generates a fresh keypair. For a split, one keypair per piece, each its own instrument.
4. The device builds the claim link (Section 4.1), or, for a twin, encrypts the secret and builds the twin links (Section 4.4).
5. The creator reviews and funds (Section 6.2). Until funding verifies, the instrument is in state created and worth nothing.
6. On funding, the record moves to funded and the presentations (card face, print option) become available under their live gates.

### 6.2 Fund (the entry edge)

Funding is one transaction, signed by the creator's wallet in Phantom, containing:

1. The value transfer: SOL to the ticket account, or the token amount to the ticket's associated token account (created in the same transaction when needed).
2. The fee stipend in SOL, so a claimant needs no SOL of their own: 0.001 SOL for a SOL ticket, 0.005 SOL for a token ticket. The ticket pays its own claim network fee from this stipend.
3. The platform fee: 0.10% of the funded value, taken in the funded asset, to the platform fee wallet's token account for that asset (created in the same transaction when needed). The fee is computed from the house tier constant (PLATFORM_FEE_BPS) and printed as its own line on the creation review BEFORE the creator signs. A creator who is the fee wallet pays no fee leg.

Funding runs the house pipeline without exception: spend-cap check valued live; have-vs-need refusal covering amount plus stipend plus fee plus any account rent the transaction creates; pre-flight simulation of the exact transaction; and the link is presented as funded only after the funding transaction is FINAL on-chain. Settlement inside the app runs through the ticket funding path (pending kinds ticket-fund and gift-fund).

Registration: after finality, the app posts the ticket to the registry (`POST /v1/tickets`). The registry verifies the funding transaction against the chain (`verifyTicketFunding`) and only then accepts the record. An unbacked or misreported ticket cannot register. For a twin, registration additionally reports `locked: true`, the registry's only twin fact.

The gift card rail variant: the buyer pays by card through store checkout; the store funds exactly that ticket from the card settlement; the device record flips to card-paid on polling the order. The rail is built; its checkout leg is gated on the store's Stripe keys being configured (Section 12).

### 6.3 Transfer: the handover (all tiers)

1. The holder shows or sends the instrument: the claim link or its QR (Tier A), the card image or link (bearer card), the paper itself (printed note), both pieces (twin), or the handover link (Tier B).
2. No server is contacted. No record is written. No chain transaction exists. For Tier B handover this is suite-pinned at zero network calls.
3. The receiver imports the instrument into their app (scan or paste). For Tier A, import derives the pubkey from the secret locally; for a twin note piece alone, import shows the locked public face and waits for the key; for a key card alone, import shows the explanation face (note number, no balance read, no claim).
4. The transfer is complete at possession. There is no protocol message that completes it, and no undo.

Acceptance discipline (normative guidance every surface SHOULD present): a receiver who wants certainty checks the instrument's public state before accepting (funded, remaining amount, locked or not), and sweeps or re-secures promptly after accepting (Sections 6.5 and 9.3). An unchecked handoff carries the same risk as cash from a stranger; the Sendapay slip copy says exactly this, and Tier A surfaces say the equivalent.

### 6.4 Transfer offline, and validation without a network (Group 1)

The hard case the architect named: a receiver with no connectivity must decide whether to accept an instrument they cannot check online. The protocol's answer differs by family, and the difference is stated plainly.

**Tier A (ticket, card, print).** Offline validation is IMPOSSIBLE in the strong sense, and the protocol does not fake it. The claim link proves possession of a secret; only the chain and registry can prove the account behind it is funded and unspent. A receiver offline can check: the link is well-formed, the secret derives a pubkey, the printed note number matches that pubkey, and, for a twin, that the two pieces decrypt to the note's own pubkey (this check is fully offline and cryptographic; Section 6.9). They cannot check funding or spent state. The mitigations are procedural and printed on the note itself: check before you accept (when any connectivity exists, the note-number verify reads public state only); prefer denominations, whose loss bound is the face value; and sweep at the first connection, because the first full sweep wins (Section 9.2). Multi-hop offline circulation is therefore supported as a practice with a known risk window, exactly like accepting cash that could be counterfeit: the instrument is checkable at the edges and at any connected moment, and the denomination caps bound the cost of a bad acceptance.

**Tier B (sovereign note).** Offline validation is PARTIAL and cryptographic. A receiver who holds the issuer's public keys (published at `GET /v1/etickets/keys`, cacheable in advance) can verify a note's signature against the denomination and epoch key entirely offline: a forged note fails. What they cannot check offline is whether the serial was already spent. Acceptance offline is therefore sound against counterfeiting and exposed only to a double-spend of a genuine note, which the melt door refuses for the second presenter (Section 9.2). SPECIFIED HERE as a protocol choice: an offline receiver SHOULD treat a Tier B note as provisionally accepted and MUST melt or reissue at first connection; surfaces SHOULD word offline acceptance exactly that way.

**Twin note.** The twin is the offline validation upgrade for storage and for high-value handover: the receiver can verify, offline, that the note piece and key piece belong together and decrypt to the note's pubkey, before any network exists. A single stolen or copied piece validates to nothing and spends nothing.

**Sendapay slip.** Offline validation is FULL for authenticity: the 162-byte payload carries the issuer signature, and the shipped Ed25519 verifier checks it offline in any environment. Spent state is not checkable offline; the optional issuer status door (five states, by claim id hash) is the online check, and the slip copy names an unchecked handoff as cash-from-a-stranger risk. (SPECIFIED-NOT-BUILT.)

### 6.5 Redeem (the exit edge)

Tier A chain claim:

1. The holder opens the claim link. The app reads the fragment locally, clears it, and builds the claim view from chain state plus the registry public view plus link metadata. The chain and registry are authority; the metadata is not.
2. The claim transaction is signed by the ticket's key alone; the ticket is the fee payer, spending its stipend. The claimant's wallet never signs. Connecting a wallet, or pasting an address, supplies only the destination.
3. A full claim sweeps every token balance to the destination, closes the ticket's token accounts (rent returns to the destination), and sweeps the SOL remaining after the network fee.
4. A partial claim (kind partial, or a partial amount) moves up to the applicable maximum and leaves the rest claimable under the same link.
5. The registry records the claim after chain verification. The public view thereafter shows the ticket as claimed, with the claiming transaction, which is how a claim sheet on another device can say "already claimed" instead of failing blind.
6. The creator can reclaim an unclaimed ticket at any time with the same link. The creator's copy is a full claim; Section 9.3 is the honest consequence.

Boundary rule (from Round 210, normative): melt credit (`credited_base`) spends on the pay leg exactly like funded principal, but the chain claim rail stays bounded by the destination ticket's chain-verified funding. Implementations MUST NOT let credited principal inflate what the chain rail will pay out beyond verified funding plus recorded credits as the Worker's remaining math defines them; the Worker's math is the reference implementation of this rule.

Tier B melt (the note's redemption):

1. The holder presents {denom, epoch, serial, signature, to_ticket} to `POST /v1/etickets/redeem`.
2. The Worker verifies the signature against the denomination key (forged or wrong-serial: 403, signature_refused; no key for that denomination and epoch: 403).
3. The epoch is enforced (expired: 422, token_expired).
4. The destination is validated BEFORE any spent mark is written: it must be a registered USDC ticket (unknown: 404; wrong asset: 422; terminal: 409). A failed melt never burns a note.
5. The spent guard is written; the destination ticket gains `credited_base` and an `eticket_credits` entry of amount and time only.
6. A second presentation of the same serial is refused (409, double_spend).

### 6.6 Partial redemption and change-making

Change-making is a designed flow, not an accident, on both rails:

- **Pay leg change (Tier A).** A partial payment pays part of the principal to the receiver's fresh ticket (or wallet) pubkey; the remainder stays on the same ticket under the same link. The ticket sits in state partially paid, and every remaining computation, on either rail, nets both claims and payments.
- **Partial chain claims.** Kind partial caps each claim; any ticket can also be claimed in part by amount, leaving the rest under the same link.
- **Vault change (Tier B).** A deposit breaks into denominations greedily (100, 50, 20, 10, 5, 1), so a vault naturally holds change. A sub-$1 remainder stays on the backing ticket as the holder's principal; it is never stranded and never rounded.
- **Sendapay slip change (SPECIFIED-NOT-BUILT).** The Pay design's later slices include slips issued as denominations and given as change by a merchant. Until that slice builds, a slip is redeemed whole or not at all, and the spec says so rather than implying a change flow exists.

### 6.7 Split and merge

- **Split (BUILT).** At creation, kind split divides one total across a set of tickets, each with its own keypair, link, and registry record, tracked on-device by batch id, index, and count. After creation the pieces are independent instruments; the set is bookkeeping for the creator, not a protocol object any server tracks as a set.
- **Merge.** There is no merge instrument operation, by design. Consolidating value means claiming or paying the pieces into one destination (a fresh ticket, a wallet, or a vault deposit) through the ordinary rails. SPECIFIED HERE: no future round may add a merge that bypasses the one-principal accounting of the pieces being merged.

### 6.8 Gift flow (BUILT)

1. The giver picks a gift preset ($1, $5, $10, $25, $50, $100 USDC on the shelf) in the Store gift shelf or the Tickets desk.
2. Funding runs one of two rails: Phantom (the giver signs the funding transaction through the house pipeline) or card (store checkout; the store funds the ticket from the card settlement; gated on Stripe configuration, Section 12).
3. The giver hands over the card, link, or printed note. The receiver needs no account, no wallet, and no prior relationship with the house.
4. The receiver claims under Section 6.5 whenever they choose. An unclaimed gift remains the giver's reclaimable property in the only sense bearer instruments allow: the giver's retained copy is a full claim (Section 9.3), and gift copy MUST NOT promise otherwise.

### 6.9 Timelock release (BUILT, app-enforced)

1. A timelock ticket funds and registers like any other, carrying `unlockAt`.
2. Before the unlock time, the app's claim flow refuses and says why, and says the second half of the truth as well: the lock is enforced by the app, and the secret is a full Solana key that another tool can spend early. The printed note for a timelock prints its unlock date on the sheet.
3. At and after the unlock time, the ordinary claim flow runs unchanged.
4. There is no early-release protocol action, no house override, and no expedite. A sender who needs the value back before the date uses their retained copy like any holder (Section 9.3), which is precisely why the kind is described everywhere as a scheduled gift, not a vault.

### 6.10 Reissue after loss or damage (Tier B, BUILT)

The reissue rail (Round 215) exists for the case cash cannot solve: a note whose handover went wrong, or a holder who wants a fresh, unlinkable note for a receiver instead of passing on a note with a past.

1. The sender's device generates a one-time code (32 bytes, hex) and computes `credit_hash = SHA-256("shopstream-eticket-reissue:v1:<code>")`.
2. Melt-to-credit: `POST /v1/etickets/reissue/melt` {denom, epoch, serial, signature, credit_hash} runs the melt verification in order (signature, then expiry, then the double-spend guard) and, instead of crediting a ticket, writes an anonymous credit under `eticket:reissue:<credit_hash>` with exactly the fields {denom, epoch, at, expires_at}. Aggregates: redeemed up, outstanding down.
3. The sender hands the receiver the reissue link `#r=<code>&denom=<d>` (fragment only).
4. Issue-from-credit: the receiver generates their own serial and blinded value and calls `POST /v1/etickets/reissue/issue` {credit_code, denom, blinded}. The Worker re-derives the hash from the code (the code itself is never stored), checks the denomination matches (mismatch: 400), refuses an expired credit (422, and deletes it), blind-signs under the ISSUANCE epoch's key (the next-month key the keys door answers for by default, so a credit never strands value in a dying epoch), deletes the credit, and bumps aggregates: issued up, outstanding up, with issued_ticket and issued_coffer untouched, because the backing remains the melted note's original debit. That last point is what keeps the proof-of-backing invariant exact across reissues.
5. One credit issues exactly one note. A sequential second claim is refused because the credit is gone. The same-instant cross-edge race is the read-then-write KV race named in Section 9.6; it is inherited from Tier B, not introduced here.

Properties: the receiver's note is unlinkable even to the sender, because the receiver chose the serial and the sender never sees it; the stored records (spent guard plus credit) carry no wallet, no serial, and no pair. The 30-day credit expiry is stated to the sender before the link exists; unclaimed value retires with the credit, and that sentence is part of the flow's copy, not a footnote.

For Tier A, loss is final and the protocol says so in Section 9.5: there is no reissue of a lost claim link, because no server ever held the secret that could reissue it. Damage to a printed note is loss, unless the creator's device copy survives, which is the twin note's reason to exist.

### 6.11 The Sendapay slip lifecycle (SPECIFIED-NOT-BUILT)

1. **Issue.** The issuer builds the 162-byte payload (Section 4.6) and signs it in their own wallet. At issuance the host reads the issuer wallet's balance on chain (a read; it writes nothing) and refuses any slip that would take total outstanding slips past that balance. Outstanding totals are derived from registry records, never kept as a stored counter that can drift. The registry records the claim id hash, amount, token, and expiry.
2. **Transfer.** Possession. Nothing is recorded, no server is contacted, no chain is touched. An optional endorsement mode lets a holder's wallet countersign the claim id to the next holder for theft resistance; pure possession remains the default, because that is what bearer means.
3. **Status check (optional).** The issuer door answers for a claim id hash with one of: good, redeemed, void, expired, unknown.
4. **Redeem.** The holder presents the slip and names any destination wallet, with no account required. The registry flip and the payout record are created together; the payout is built unsigned and signed by the issuer wallet; the landed transfer passes the same balance-delta classification as every Sendapay settlement. The flip is atomic and final: a record carrying a redeemed time can never redeem again. If a payout fails to land, the record says so; the claim is not silently reopened, and completing or reversing it is a recorded decision. Refusals come back by name: already redeemed, claim void, claim expired.
5. **Void.** The issuer can kill an unredeemed slip (a lost or stolen code), with the reason recorded.
6. **Expiry.** Default life 90 days, set by the issuer inside a cap. Expiry bounds the open promise, returns unredeemed value to the issuer's free balance, and caps how long a copied slip can circulate before it is waste paper. SPECIFIED HERE: the cap value itself was not fixed in the 2026-11-30 design and is an open decision (Section 13.4); until it is fixed, no implementation may ship an issuer-set expiry without a protocol cap.
7. **Anchoring (optional).** A batch anchor, one memo transaction carrying only a hash of the day's claim id hashes, proves slips existed by a time and reveals no amount, no holder, and no count beyond the batch.

---

## 7. The bearer wallet (use-case group 2)

### 7.1 What the wallet is

The QR Wallet (Round 215) is a notes vault inside the existing Wallet door of ShopStream: Deposit, Hold, Send, presented as the NOTES vault. It adds no new tab and no new asset. Its unit of account is the Tier B sovereign note. Device state is two stores: `vaultNotes` (note records: serial, signature, denom, epoch, at, via) and `vaultMeta` ({backing: [ticket pubkeys], warned: bool}).

Balances are computed on-device from held notes, as a sum of denominations. There is no server-side balance. Nothing the vault writes carries a wallet's balance, a note's secret in the clear at rest beyond melt-time presentation, or a sender-receiver pair.

The first deposit on a device is gated by the vault warning, in substance: notes live on this device; lose it with no backup and the notes are gone; backup means printed notes or a twin split; there is no recovery and no house override.

### 7.2 Deposit

1. A deposit creates a fresh Tier A backing ticket on the device (USDC, kind standard, flagged as a vault deposit backing ticket) and funds it through the Section 6.2 pipeline unchanged: Phantom signs, the Worker chain-verifies, the registry records the funding.
2. The vault then breaks the backing ticket's registry remaining (amount_base + credited_base, minus claimed_base, minus paid_base) into denomination notes by greedy cash breakdown (100, 50, 20, 10, 5, 1 dollars), one ticket-backed Tier B issuance per note (Section 5.4, Section 6.10's sibling flow at `POST /v1/etickets/issue`).
3. The break loop re-reads the registry remaining before every note, and the Worker re-checks backing per note regardless, so an interrupted break resumes exactly where it stopped and can never over-issue.
4. Any sub-$1 remainder stays on the backing ticket as the holder's principal. The backing ticket is an ordinary ticket the user also sees in My tickets.

Deposit backing is ticket-backed by decision, not by default: the ticket rail stands on the same chain-verified funding as every other ticket, needs no grant or Coffer registration before a first deposit, and inherits the unbacked-issuance refusal instead of rebuilding it. Tier C remains available as issuance backing for the Pay surface (Section 7.5) and is untouched by the vault.

### 7.3 Hold, send, redeem

- **Hold.** Notes sit in the vault. The vault's render includes a live proof-of-backing line (Section 7.4).
- **Send.** Two ways, both Section 6: handover (the note itself moves by link or QR, zero network calls, zero records) and reissue (melt to an anonymous credit; the receiver issues a fresh note unlinkable even to the sender).
- **Redeem.** The Section 6.5 melt into one of the holder's own funded, non-terminal USDC tickets (default the newest eligible backing ticket; a picker lists the rest), landing as credited principal claimable and payable through that ticket's existing surfaces. If no eligible ticket exists, the vault says so and offers to create one through the ordinary Tickets flow. The flow's copy states the design's sentence: cashing out to a wallet is a chain touch, public like any wallet funding.

### 7.4 Proof of backing

`GET /v1/etickets/backing` is derived from the aggregates alone; it introduces no stored fields. It returns, per denomination, {issued, redeemed, issued_ticket, issued_coffer, issued_base, redeemed_base, backing_base, outstanding_base, fully_backed}, where backing_base is the denomination times (ticket-backed plus Coffer-backed issuance), and totals {issued_notes, redeemed_notes, issued_base, redeemed_base, backing_base, outstanding_base, fully_backed}. Fully backed means outstanding is at or below backing for every denomination and in total. Reissue issuance moves no backing counters, so the invariant holds across reissues exactly. Anyone can read this endpoint: the system's total liability and its cover are public facts, while every individual position is private. That asymmetry is deliberate and is the Group 2 sales pitch in one line.

### 7.5 Tier C: the Coffer private wallet

Tier C (Round 210) is how issuance is funded when the user should never see a per-note funding act:

1. The user registers a Coffer wallet address (`POST /v1/etickets/coffer/register`, grant-authenticated). The pattern is Coffer's agent-wallet pattern and Sendapay agentpay's policy shape: the wallet is the budget; the owner funds it and caps it; Coffer never signs server-side.
2. Funding (`POST /v1/etickets/coffer/fund`) credits the owner's Worker-side ledger only after chain verification of a real USDC transfer into the registered wallet. A funding transaction credits exactly once, globally (`eticket:funded:<tx signature>` guard).
3. Policy (`POST /v1/etickets/coffer/policy`) sets a per-draw cap and a per-period cap (30-day period; 0 means no period cap). Draws beyond a cap are refused (403, policy_cap); draws beyond balance are refused (422, insufficient_balance). A signing failure refunds the draw before answering.
4. Issuance with Coffer backing debits the ledger under those caps and blind-signs. The Tier B registry counts the note without learning whose draw it was; the ledger's draw entry is {kind, denom_class, amount_base, at} and contains no token data, because the server never learns of a token.
5. The owner can always read their own position (`GET /v1/etickets/coffer/me`, grant-authenticated): balance, totals, funding and draw history, policy. It is their money and their door.
6. User-facing copy names none of this on the Pay surface. Coffer is plumbing. The user sees normal Pay.

### 7.6 Confidential flows for payroll, suppliers, and institutions

How Group 2 maps onto real flows, using only machinery defined above:

- **Payroll.** An employer funds one Coffer wallet (one visible funding act) or a series of backing tickets, issues denomination notes per pay packet, and hands them over or reissues them to each employee's vault. House records show aggregate issuance by denomination and the employer's own ledger; they do not show which employee received which note, or any employee at all. Employees redeem at the exit edge on their own timing.
- **Supplier payments.** Payment is by handover (no record anywhere) or reissue (two unjoinable records: an aggregate movement and a credit with no parties). The supplier's acceptance check is the melt itself, or the public proof-of-backing for the system as a whole.
- **Private balances and DeFi.** A holder's balance exists only on their device as a set of notes. There is no server-side balance to leak in a breach or correlate on a public ledger, because the ledger saw only the funding edges. Positions entered from redeemed principal are ordinary wallet acts from that point; copy MUST NOT claim the bearer layer's confidentiality covers what a user does after cashing out to a public wallet.
- **Institutional flows.** Denomination and epoch structure give clean accounting at the edges (funding totals by denomination from the aggregates; the institution's own Coffer ledger for its draws) with no counterparty ledger in between. The two clocks procedures must be written around are the monthly epoch and the 30-day reissue credit expiry.

### 7.7 How the wallet differs from the cash notes

Same notes, different posture. Group 1 circulation optimizes for zero-infrastructure transfer: paper, QR, no network, acceptance risk bounded by denomination. Group 2 optimizes for confidentiality at scale: value rests in a vault on a device, moves by handover or reissue over whatever channel the parties already use, and touches servers only at melt and issue, where the records are aggregates and hashes. A note does not know which group it is in. The flows around it decide, and a note can cross from one group to the other (a payroll note can be printed; a printed note's value can be swept into a vault deposit ticket) without any conversion step, because the instrument never changed.

---

## 8. Interoperability

### 8.1 One instrument, three surfaces

- **ShopStream (Store and Wallet).** The origin surface and the reference implementation. The Store sells and gifts instruments (gift shelf, the bearer card product on the gift-tickets category riding the existing gift rails); the Tickets desk creates, funds, pays, prints, and twins; the Wallet holds tickets as assets and hosts the QR Wallet vault.
- **Sendapay Pay.** Two distinct integrations, labeled separately because their status differs. First, the Pay adoption of the Tier A pay leg (BUILT as an endpoint and spec; the ShopStream app implements the flow today): a Pay surface creates or fetches a receiver ticket pubkey, presents the pay statement flow, and reads the ticket's public registry view for acceptance ("paid to my ticket, amount X, unspent remainder Y"). Second, the Sendapay slip (SPECIFIED-NOT-BUILT, Section 6.11), which is Pay's native bearer form: issued by a merchant against its own wallet, accepted on pay pages, and redeemed at the issuer door. Later design slices add paying with a slip on a pay page and slips sold as denominations and issued as change.
- **Senda.** Senda adopts the ticket protocol from the ShopStream spec; the protocol document has carried an adoption section since Round 209 for exactly this. Status, plainly: the rail, the endpoint, the canonical statement, and the spec are live on the ShopStream side; Senda's own in-app ticket integration (a bearer payment method inside Senda's Send UI calling the same pay endpoint and public view) is NOT YET WIRED in the Senda tree, whose only "tickets" today are unrelated paper option and parlay books. When it lands, it is a wiring job against this protocol, not a second system, and there MUST NOT be a second registry.

### 8.2 The instrument crosses surfaces unchanged

A ticket created in ShopStream is claimable by anyone holding its link, in any conforming surface, because the claim needs only the secret and a destination address. A sovereign note issued against ShopStream's keys melts at the one melt door regardless of which surface the holder used to receive it. Interoperability in this protocol is not a bridge or a sync; it is the absence of surface-specific state in the instrument itself.

### 8.3 The Phantom grant door

BUILT (Round 208; qa 45/0; Worker test-grants 24/24):

1. The app requests a nonce (`POST /v1/grants/nonce`): single-use, wallet-bound, 10-minute window.
2. The wallet signs one message in Phantom: `shopstream-grant:v1:<wallet>:<nonce>`. A signMessage, not a transaction: no fee, nothing moves.
3. The Worker verifies the Ed25519 signature (`POST /v1/grants`) and issues a grant token with a 12-hour lifetime, stored server-side with its expiry in the record itself (validation reads the record's expiry, never KV TTL alone). Issuing a new grant revokes the wallet's previous one.
4. Consumers present {wallet, grant}. A live grant authorizes the act with no further signature. A server verdict under a grant (for example `no_proof` on the research desk, where the grant proves identity only and eligibility remains the surface's own rules) is final. Only a refused grant or silence forgets the grant and falls back to the per-act signature flow, byte-for-byte the pre-grant behavior.
5. `GET /v1/grants/me` validates and names the wallet; `POST /v1/grants/revoke` kills a grant and answers identically for unknown tokens, so the door is not an oracle.

Ticket actions ride the door as follows: the pay flow runs grant-first through the door's ensure function; a stored live grant costs no signature; the Round 209 pay block introduces no per-act wallet signature of its own. The door's limits are protocol law (principle P7): funding still takes Phantom's per-transaction signature; the pay statement and claims are signed by the ticket key, not the wallet, and a missing grant never blocks them and never triggers a fallback wallet signature; Lab-verified surfaces (certificates, handles) keep per-act signatures because the Lab is a different server that cannot read Worker grant state; the DCA desk runs its own challenge-to-JWT flow for the same reason. All of those still sign through the one low-level signMessage path in the app, so signature byte-shape handling lives in exactly one place.

Grant pattern provenance: the design follows Senda's own grant (`senda-grant:v1:<wallet>:<nonce>`), the same one-message pattern, ported deliberately so the house has one grant shape across apps.

---

## 9. Security model and threat table

### 9.1 Adversaries and assumptions

The protocol assumes: the holder's device is honest at the moment of use (a compromised device defeats any bearer design, and Section 9.6 says so); the chain is final as Solana defines finality for the funding verification; the registry operator is honest-but-curious for Tier A (it runs the doors correctly and can read its own records) and is removed from payment content for Tier B by construction; and Phantom signing is under the user's physical control. Issuer key custody for Tier B is a named weak point of the current build (Section 9.6), not an assumption.

### 9.2 Double-spending

- **Inside the system, online.** Prevented by the one-principal rule (P6). Tier A: every rail's remaining math subtracts claims and payments on both rails; a fully paid or claimed ticket is terminal everywhere; the registry refuses a second spend of the same principal (pay on a spent ticket: 409; claim of spent principal: refused). Tier B: a serial spends exactly once; the spent guard is written at melt before credit lands, and destination checks run before the guard so a failed melt never burns a note.
- **The copy problem (Tier A).** A claim link is copyable data. A payer who keeps a copy after handover can sweep the underlying funds with another tool before the receiver does. No design in this family can prevent the sweep; the protocol's defenses are the pay leg (once a payment is recorded, that principal cannot be honored twice anywhere, and a receiver who sweeps promptly holds funds the payer's copy can no longer reach) and speed (receivers are told, in copy, to sweep promptly). The first full sweep wins. This is Section 6 of the original ticket protocol and it has never been softened.
- **Offline window.** An instrument accepted offline (Section 6.4) may already be spent. The exposure lasts until the receiver's first connected check or sweep. Denominations bound the loss per acceptance; the twin construction removes the single-copy risk for storage; nothing removes the window itself, and no surface may claim otherwise.
- **The KV race (Tier B).** Spent-marking and reissue-credit deletion are read-then-write operations on serverless KV. Sequential double-spends are refused and proven. Two spends of one serial landing in the same instant on different edges are the residual race. The named production hardening is a single-writer spent set (a Durable Object). Until that hardening lands, the race is a stated limit of the build, sized honestly: it requires simultaneous presentation of the same serial at two edges within the KV propagation window.
- **Sendapay slip.** A slip can be shown to two people; no design can stop the showing. The guarantee sits where it can be kept: a claim cashes in exactly once, enforced by the registry's atomic flip. (SPECIFIED-NOT-BUILT.)

### 9.3 Secret leakage and print copying

- A claim link in a screenshot, a forwarded message, a browser history sync, or a photograph of a printed note is the money, in whoever's hands it lands. The app mitigates at the edges: fragments are cleared from the address bar immediately on read; secrets exist only in device storage and fragments; no server ever receives one, so no server breach can leak one and no analytics pipeline can capture one.
- Print copying is total: a copy of the paper is a copy of the money, and the note prints that sentence on itself. Physical mitigations are the holder's: envelope, scratch cover, and the twin split for anything stored rather than spent.
- Support can never restore a lost link, because no server-side secret exists to restore. Clearing a device's storage loses its unclaimed secrets for good. Both facts are stated at creation, before funding.

### 9.4 Counterfeiting

- Tier A: an unfunded or underfunded forgery is worthless by construction; registration requires chain-verified funding, and every claim reads the chain. A fabricated link derives a pubkey with no funded account behind it.
- Tier B: forgery requires the issuer's RSA private key for that denomination and epoch. Wrong-denomination and forged signatures are refused at melt (403). Offline, signature verification against published keys catches forgeries without any network (Section 6.4).
- Sendapay slip: forgery requires the issuer's signing key; the offline verifier catches edits, swapped issuers, and transplanted signatures, and the protocol module's test family pins exactly those tamper cases. (SPECIFIED-NOT-BUILT.)
- Printed presentations inherit the tier beneath them: a photocopied genuine note is a copy problem (Section 9.3), while a fabricated note is a counterfeit that fails at first verification or sweep.

### 9.5 Issuer and house risk

- Tier A has no issuer risk in the usual sense: there is no issuer. Backing sits on the ticket's own account from the moment of funding; the house cannot freeze, reverse, or redirect it, and the registry cannot move value (it holds no secrets and no keys to ticket accounts).
- Tier B has a real issuer: the house's denomination keys. Compromise of a denomination key for a live epoch would let an attacker sign genuine notes for that denomination until the epoch ends. Current-build custody is the named weakness: issuer keypairs live in the registry's own KV store in this build, and the named hardening step before large value is to move key material behind a Worker secret or a split store. Total Tier B liability is bounded and auditable: outstanding can never exceed funded principal debited, because every signature out the door is paid for first, and the proof-of-backing endpoint makes the invariant publicly checkable.
- The Sendapay slip has explicit issuer risk, printed on the slip: while a slip circulates, the underlying tokens sit in the issuer's wallet, backing the issuer's signed promise with its own balance. The backing check at issuance refuses slips that would take outstanding past the wallet balance, and outstanding is derived from records, never a stored counter. But the check is an issuance-time guard, not a lock: an issuer can spend its own wallet down after issuing, because it is their key and their wallet. A stronger option, locking backing inside the Sendapay Anchor program at issuance, is deliberately not in version one: the program's standing doctrine is that it never holds funds, and changing that is a program change needing its own release and its own proof. A receiver's real protection is the same as with a gift card: the issuer's name is on the slip, and redemption is with that issuer.
- Twin loss is issuer-independent and absolute: lose either piece and the money is locked forever, with no recovery and no house override. Creation copy says so before funding and steers twins to storage amounts.

### 9.6 What the protocol does NOT protect against

Stated plainly, as normative honesty for every surface's copy:

1. A compromised holder device. Malware that reads device storage or the screen at scan time takes the instruments on it. No protocol layer fixes an endpoint.
2. A holder who gives the instrument away and regrets it. Bearer transfer is final; there is no reversal, freeze, or clawback on any rail.
3. Loss. A lost link, a lost device without backup, a lost twin piece, an unclaimed reissue credit past 30 days, a Sendapay slip past expiry: the value is gone or retired, by design, and support cannot help because the house never held what was lost.
4. Timing correlation by a live-traffic observer (Tier B). The stored records cannot link issuance to spend; an operator watching requests arrive in real time can correlate timing, as with any online ecash deposit. The guarantee covers records, not traffic.
5. The same-instant cross-edge double-spend race on serverless KV (Section 9.2), until the single-writer hardening lands.
6. An issuer spending down its own wallet behind outstanding Sendapay slips (Section 9.5). The slip is a named issuer's promise, not a segregated deposit.
7. App-enforced rules mistaken for cryptographic ones. The timelock is the standing example: the app refuses early claims; the key itself does not.
8. Anything a user does after cashing out to a public wallet. The exit edge is a public chain touch, like any wallet funding.

### 9.7 Threat table

| Threat | Tier A ticket | Tier B note | Sendapay slip | Residual risk |
|---|---|---|---|
| Double-spend, online | One-principal accounting across rails; terminal spent state; 409 refusals | Spent-serial guard; one melt per serial | Atomic registry flip; redeem exactly once | None inside the doors |
| Double-spend, offline acceptance | Not detectable offline; denomination bounds; sweep promptly | Signature verifies offline; spent state does not | Signature verifies offline; spent state does not | The offline window itself (9.2) |
| Retained copy sweep by prior holder | Possible until receiver sweeps; pay leg locks paid principal | Handover copies fail at melt once spent; sender's kept copy is a spent serial | Copy can be shown twice; second cash-in refused | Tier A race to sweep |
| Counterfeiting | Chain-verified funding; unfunded links are worthless | RSA signature per denom and epoch; offline verifiable | Issuer Ed25519 signature; offline verifiable | Issuer key compromise (Tier B, slip) |
| Secret leakage via servers | Impossible by construction; no server sees a secret | No serial or secret is stored | Slip itself never stored; claim ids hashed | Device-side leakage only |
| Print copying | Copy equals money; printed warning; twin split for storage | Notes are data; printing a note is making a copy that dies at first melt | Copy equals a showing; cash-in once | Physical custody is the holder's problem |
| Redemption front-running | Claim is signed by the ticket key; destination is in the signed act | Melt credits a named destination ticket, checked before the spent mark | Payout destination named by the presenter at redemption | A stolen instrument redeems for the thief; that is bearer semantics |
| Issuer failure or misbehavior | No issuer exists | House keys; liability capped by paid-first issuance; public backing proof | Issuer wallet backs slips; issuance-time balance check only | Slip issuer risk (9.5), printed on the slip |
| Registry operator curiosity | Sees funding, payment, redemption records (Section 10) | Sees aggregates, hashes, credits without parties | Sees issuance and redemption (it is the issuer's registry) | Tier A visibility is the stated price of the pay leg |
| Same-instant double-spend race | Chain finality governs claims; registry math is sequential per record | Read-then-write KV race across edges | Registry flip is atomic by design requirement | Tier B race until single-writer hardening |

---

## 10. Privacy model

### 10.1 What is on-chain

Only the edges. Funding transactions (creator wallet to ticket account, with stipend and fee legs) and claim or sweep transactions (ticket account to a destination) are ordinary public Solana transactions. Under the Sendapay profile: a balance read at issuance (writes nothing), the redemption payout (one ordinary public transfer from the issuer wallet), and the optional batch anchor (a memo carrying only a hash of claim id hashes; no amount, no holder, no count beyond the batch). Nothing else in this protocol ever touches the chain. Creation, handover, pay leg payments, melts, reissues, and holds write nothing on-chain.

### 10.2 What the registry records, per tier

- **Tier A.** Funding (ticket pubkey, asset, amount, funding signature), claims (amounts, claiming transaction), pay leg payments (ticket pubkey to receiver pubkey, amount, time), melt credits into tickets (amount, time), and the locked flag for twins. Never: a secret, a name, an account identity, or a wallet's broader history.
- **Tier B.** The exhaustive list of Section 5.4: issuer keys, spent-serial hashes with {denom, epoch, at}, per-denomination aggregates, reissue credits with {denom, epoch, at, expires_at} under a code hash. Never: a serial in the clear, a blinded value, an unblinded signature at issuance, a payer, a receiver, or any issuance-to-spend join key.
- **Tier C.** The owner's own ledger (Coffer wallet, balance, funded and drawn totals, policy, per-owner history of funding and draws with amounts and times). This is the owner's accounting of their own money, behind their own grant. Draw entries contain no token data. The Tier B registry's counters increment without learning whose draw funded a note.
- **Sendapay slip.** Claim id hashes with amount, token, expiry; redemption records with time and payout signature; void records with reasons. Never the slip itself. (SPECIFIED-NOT-BUILT.)

### 10.3 What is never recorded anywhere

- Any ticket secret, in any form a server could use. (Device storage is the holder's own risk surface, Section 9.6.)
- A Tier B handover. There is no record because there is no server contact; the Worker has no door that could create one.
- The path of a Sendapay slip between issuance and redemption. The issuer knows what it issued and what was redeemed; it does not know, and cannot reconstruct, the hands between.
- Names, emails, or account identities attached to any instrument event in any tier.

### 10.4 What the house can and cannot see, in one paragraph per tier

Tier A: the operator can see funding, payment, and redemption records (pubkeys, amounts, times) and cannot see secrets or move value. The approved sentence, used in the app and the journal, is: private from the public chain, not invisible to the house. Tier B: the house sees deposits (funding edges), redemptions and reissue movements as aggregate events, and aggregate denomination flow; it never sees a sender-to-receiver pair and never sees a handover at all. Denominations are visible to the issuer at issue and melt, on the cash model: the bank sees the bill's denomination, never whose hands it passed through. Tier C adds only the owner's own funding ledger, which names no note and no counterparty. Sendapay slip: the issuer sees its own issuance and redemption, the minimum a redemption promise requires.

---

## 11. Fees and economics

- **Funding fee (BUILT).** 0.10% of funded value, taken in the funded asset, inside the funding transaction, printed on the creation review before signing, computed from the single house constant. A creator who is the fee wallet pays no fee leg.
- **Claim stipends (BUILT).** 0.001 SOL (SOL ticket) or 0.005 SOL (token ticket), funded by the creator as part of the funding transaction, so a claimant needs no SOL. The network fee of a claim is paid by the ticket from this stipend.
- **Transfers between holders (BUILT rule).** No fee. Handovers, pay leg payments, melts, and reissues carry no explicit transfer fee charged by the protocol. The pay leg's cost to the house is a registry write; the melt's cost is a registry write; neither is metered to the user in the current build.
- **Redemption (BUILT rule).** A chain claim costs the network fee only, paid from the ticket's stipend. Cashing out to a wallet is a chain touch and is priced like one: the network's price, not the house's.
- **Where the house earns.** At the edges, by design: the funding fee, and the ordinary economics of the surfaces around the instruments (the Store's gift and card rails, the Shop's trading fees under their own rules). The middle is free because the middle is the product: cash-like circulation that costs nothing per hop is the property the whole protocol exists to provide. This matches the house's standing zero-explicit-fee direction for transfers, with monetization at edges and in surrounding services rather than per-payment tolls.
- **Not configured, labeled as such.** No fee is charged today on Tier B issuance, melt, or reissue, and none is specified as switched on; any future issuance or melt fee is a protocol amendment under Section 14, not a configuration toggle. The Sendapay slip design names no issuance or redemption fee; any fee there is likewise unconfigured and must not be implied. Tier C draws are governed by the owner's own policy caps, which are limits, not fees. Coffer's own pricing (its standing request pricing and its liveCharging flag) belongs to Coffer's documents; this protocol charges nothing through Tier C beyond the funding fee already counted when backing value first entered.

---

## 12. Compliance and limits posture

- **Denomination caps.** Circulating denominations cap at $100 per note. This is the protocol's cash-physical risk bound: a single acceptance, print, or handover can put at most a denomination at risk in the standard flows. Custom-amount Tier A tickets exist and are not capped by this section; surfaces SHOULD steer stored and printed value to denominations and MUST steer twins to storage amounts per the creation copy. SPECIFIED HERE as an open point: no protocol-level maximum for a custom-amount ticket is fixed in the sources; Section 13.4 records it as a decision owed, and until it is taken, implementations MUST NOT invent one silently in copy.
- **Expiry.** Tier B notes expire at epoch end (monthly, by construction). Reissue credits expire at 30 days. Sendapay slips require expiry, default 90 days, under a cap whose value is an open decision (Section 6.11). Tier A tickets do not expire. Gift and timelock copy must match these facts exactly.
- **Asset scope.** Tier B issuance and melt are USDC-only in the current build (a non-USDC backing ticket is refused, 422 wrong_asset; melt destinations must be registered USDC tickets). Tier A tickets carry SOL or SPL tokens generally. The Sendapay slip names its token by mint, network-unambiguous by construction.
- **Network posture, stated as the records show it.** ShopStream v1.189.0, carrying the full bearer family of Rounds 208 to 215, is LIVE (deployed 2026-12-01 to 2026-12-02; live version verified byte-identical to the release tree; Pages deployment e212548d). The instruments operate against Solana through the live app. Live-leg proofs that remain the architect's own device proofs (first grant signature, first funded note, first print, twin, and vault flows on his phone) are tracked as his proofs in the release record, in the house pattern; their absence does not change the built status of any round, and this spec does not claim them done. The Sendapay slip profile stands at the Sendapay protocol's devnet posture: denominations under that profile ride the registry tokens on the company network, and the devnet posture stands until the mainnet word is given. Sendapay itself is at v1.34.0 with no bearer module; nothing in the Pay profile may be described as live, available, or shipping.
- **Card rail gate.** The gift card rail's checkout leg depends on the store's Stripe keys being configured, a standing gate. The rail is built; where the keys are unconfigured, the Phantom gift leg is the working path and copy must say the card leg is gated, not broken.
- **No regulated-activity claims.** Nothing in this protocol is a deposit, a security, or insured value, and the slip prints its version of that sentence on its face. Instruments are bearer property of their holders. Surfaces must not describe the house as holding, safeguarding, or backing user value beyond the exact mechanics of Sections 6.2, 7.4, and 9.5.

---

## 13. Implementation mapping

### 13.1 Status definitions

- **BUILT:** implemented in code and proven by the round's named suites at the counts recorded.
- **BUILT-NOT-LIVE:** implemented and proven locally, not present in the live deployment.
- **LIVE:** BUILT and present in the live deployment as verified on the real surface.
- **SPECIFIED-NOT-BUILT:** defined by this spec (or the 2026-11-30 design it consolidates) with no implementing code yet.

As of this document, the whole ShopStream bearer family is LIVE as part of v1.189.0 (see Section 12 for the verification basis and the proofs still owed to the architect's own device). The table therefore lists the family as LIVE with its proof counts, and reserves BUILT-NOT-LIVE for items whose live presence is not established in the records.

### 13.2 The table

| Component | Status | Proof of record |
|---|---|---|
| Tier A tickets: create, fund, claim, partial, timelock, split, gift (Round 159) | LIVE | qa_round159 81/0; Worker lifecycle suites (test-local2 ALL PHASE-2 PASSED) |
| Phantom grant door (Round 208) | LIVE | qa_round208 45/0; test-grants 24/24 |
| Denominations and the off-chain pay leg (Round 209) | LIVE | qa_round209 36/0; test-tickets-pay 16/16 |
| Tier B sovereign notes: blind issuance, melt, spent guard, aggregates (Round 210) | LIVE | test-etickets 45/45 |
| Tier C Coffer-backed issuance: register, fund, policy, owner read (Round 210) | LIVE (Worker rail); Pay-surface presentation is plumbing-only by design | test-etickets 45/45 (Tier C legs incl. caps and drain cases) |
| Bearer cards (Round 212) | LIVE | qa_round212 48/0 |
| Store shelf bearer card product (gt-card, catalog 59) | LIVE (rides the v1.189.0 Worker payload, catalog 59 per the release record) | CHANGELOG 1.189.0 release record |
| Printed notes with test-scan gate (Round 213) | LIVE | qa_round213 58/0 |
| Twin notes (Round 214) | LIVE | qa_round214 70/0; Worker locked-flag end-to-end check 5/5 |
| QR Wallet: vault, deposit break, handover, reissue rail, proof of backing (Round 215) | LIVE | qa_round215 56/0; test-vault ALL PASS (34 checks) |
| Senda in-app ticket integration (Send UI pay leg adoption) | SPECIFIED-NOT-BUILT | No ticket code in the Senda tree (firsthand grep, Round 209); endpoint and spec live on the ShopStream side |
| Sendapay slip: payload, verifier wiring, registry, cash-in page (Pay profile) | SPECIFIED-NOT-BUILT | Designed and audited 2026-11-30 against Sendapay v1.34.0; no protocol code changed |
| Sendapay slip later slices: pay-with-slip on pay pages, denomination sale and change, public verification battery, anchors, endorsement mode | SPECIFIED-NOT-BUILT | Build plan slices in the 2026-11-30 design |
| Tier B issuer keys behind a Worker secret or split store | SPECIFIED-NOT-BUILT (named hardening) | Round 210 checkpoint, known limits |
| Single-writer (Durable Object) spent set for Tier B | SPECIFIED-NOT-BUILT (named hardening) | Round 210 checkpoint; Section 9.2 |
| Tier B app holder before Round 215 (historical gap) | Closed by Round 215 | Round 210 named it the ship-step adoption; Round 215 built it |

### 13.3 Endpoint map (Worker, reference implementation)

- Tickets: `POST /v1/tickets`, `GET /v1/tickets/<pubkey>`, `POST /v1/tickets/<pubkey>/pay`, plus the claim and redeem report doors of the ticket registry.
- Grants: `POST /v1/grants/nonce`, `POST /v1/grants`, `GET /v1/grants/me`, `POST /v1/grants/revoke`.
- Sovereign notes: `GET /v1/etickets/keys`, `GET /v1/etickets/stats`, `GET /v1/etickets/backing`, `POST /v1/etickets/issue`, `POST /v1/etickets/redeem`, `POST /v1/etickets/reissue/melt`, `POST /v1/etickets/reissue/issue`.
- Tier C: `POST /v1/etickets/coffer/register`, `POST /v1/etickets/coffer/fund`, `GET /v1/etickets/coffer/me`, `POST /v1/etickets/coffer/policy`.
- There is deliberately NO handover endpoint. Its absence is a protocol property (Section 4.3), and a request to one answers 404.

### 13.4 Gaps and contradictions found in the sources (decisions owed)

These are recorded here because a specification that hides them would fail the architect's standing rule. None blocks v1.0; each names the decision that closes it.

1. **Two backing models under one word.** The ShopStream ticket is backed by funds locked on the ticket's own account, verified per instrument. The Sendapay slip is backed by the issuer's general wallet balance, checked only at issuance, with the issuer free to spend down afterward. Both are called bearer instruments in house copy. The protocol keeps both (they serve different issuers: a person versus a merchant), but the difference is fundamental and Section 9.5 carries it. Decision owed: whether the slip's stronger option (backing locked in the Anchor program) stays out permanently, or gets its own release; the design currently says out of version one, by doctrine, not by oversight.
2. **Expiry is three different answers.** Tier A never expires; Tier B expires monthly by epoch; the slip requires expiry with a 90-day default under a cap whose value the design never fixed. Decision owed: the slip cap value. Until fixed, Section 6.11 forbids shipping issuer-set expiry without one.
3. **Revocation exists in exactly one profile.** The slip has an issuer void. Tier A has no revoke and no freeze, by design, and Tier B has no issuer void (a melted-guard and epochs do the work instead). Any future request to "cancel" a ticket must be answered from this section: the protocol cannot, except in the slip profile.
4. **Custom-amount ceiling is unfixed.** Denominations cap circulation at $100, but no source fixes a maximum for a custom-amount Tier A ticket. Decision owed: a protocol cap, or an explicit decision that none exists, recorded either way.
5. **The spent-hash formula is written two ways.** TICKETS-PROTOCOL section 8 describes the spent key as a hash of the serial; the Round 210 record gives the domain-separated input including denomination and epoch. This spec follows the Round 210 record (Section 5.3) as the more precise and later statement of the implementation. The older document should be corrected at its next edit so the two cannot drift again.
6. **Melt credit and the chain rail.** Round 210 bounds the chain claim rail by the destination's chain-verified funding while melt credit spends on the pay leg like funded principal. The boundary is implemented in the Worker's remaining math and witness-proven, but it is the subtlest accounting rule in the system; any reimplementation MUST treat the Worker's math as normative (Section 6.5) rather than re-deriving it.
7. **Live-leg proofs.** The release record names live legs verified at ship and the architect's phone proofs as separately owed. This spec's LIVE labels rest on the v1.189.0 deployment verification; the phone proofs (first real grant, fund, pay, print, twin redeem, vault deposit and handover with real funds) remain his, and no section of this spec should be read as claiming them.

---

## 14. Versioning and extension rules

1. **This document is versioned as the protocol.** Bearer Protocol v1.0 is this text. Changes to wire formats, canonical statements, payload layouts, stored-field censuses, or state machines require a version increment and a changelog entry naming the round that implements the change.
2. **Canonical strings are forever.** A `v1` canonical statement, digest, or hash input never changes meaning. A changed format is a new versioned string (`v2`), and verifiers MUST keep accepting the old one for instruments already issued, or the amendment must state the migration and its deadline in the same text.
3. **Epochs bound Tier B change.** A change to Tier B cryptography takes effect at an epoch boundary. Notes already issued remain meltable under their epoch's keys until that epoch ends; key retention MUST cover every unexpired epoch.
4. **The stored-field census is a compatibility surface.** Adding a stored field to any Tier B record is a protocol amendment requiring the privacy argument for the field, in writing, in the amending round's checkpoint, before the code ships. Removing a field requires proof no live flow reads it.
5. **New kinds and presentations.** A new Tier A kind is an amendment to Section 3.3 with its state transitions added to Appendix B. A new presentation follows principle P8: it must be specified as a presentation of an existing instrument, or the proposal must argue, explicitly, why a new instrument is warranted. The Round 191 rule stands as precedent: certificates that carry no value live outside this protocol, and nothing enters this protocol without chain-verified or debit-verified backing.
6. **New surfaces adopt; they do not fork.** A surface joining the protocol (Senda next, per Section 8.1) implements against the existing endpoints and registry. A second registry for the same instruments is a protocol violation regardless of intent.
7. **Constants live in one place.** Fees, stipends, windows, and lifetimes in this document are read from the same constants the code charges and enforces. An implementation that hand-copies a number into a second location is defective by definition (the original ticket protocol's rule, kept).
8. **Honesty amendments are always in scope.** Correcting a label, a limit statement, or a status row toward the truth never requires waiting for a feature round.

---

## Appendix A. Field-level payload reference

### A.1 Claim link parameters (Tier A)

| Parameter | Required | Content |
|---|---|---|
| `#t=` | yes | base58 encoding of the 64-byte secret key |
| `kind=` | no | standard, partial, timelock, split, or gift |
| `asset=` | no | Mint address or symbol, display hint |
| `claim=` | no | Per-claim amount for kind partial, display hint |
| `unlock=` | no | Unix seconds, for kind timelock, display hint |
| `memo=` | no | At most 120 characters, display hint |
| `set=` | no | `<i>/<n>`, position within a split set, display hint |

All parameters after `#t=` are hints. Authority is the chain plus the registry (Section 4.1).

### A.2 Twin link parameters

| Parameter | Piece | Content |
|---|---|---|
| `#tw=` | note | base64url(0x01, IV 12 bytes, AES-GCM ciphertext of the UTF-8 base58 secret) |
| `pub=` | both | The ticket pubkey; on the note, the anchor for the decrypt-then-derive check; on the key, the note number source |
| `#tk=` | key | base64url of the raw 32-byte key |
| kind, asset, claim, unlock, memo, set | note | The Section A.1 hints, unchanged |

### A.3 Handover and reissue link parameters (Tier B)

| Parameter | Content |
|---|---|
| `#n=` | `<denom>.<epoch>.<serial>.<signature base64url>`; the note itself |
| `#r=` | The reissue code, 32 bytes as hex; fragment only |
| `denom=` | The credit's denomination, checked against the credit record at issue (mismatch: 400) |

### A.4 Pay leg request (Tier A)

```
POST /v1/tickets/<ticket pubkey>/pay
{ "to_pubkey": "<receiver ticket pubkey or wallet>",
  "amount_base": <integer>,
  "timestamp": <unix ms>,
  "signature": "<base58 Ed25519 signature by the ticket key>" }
```

Statement signed: `shopstream-ticket-pay:v1:<ticket>:<to>:<amount_base>:<timestamp>`. Window 5 minutes. Same-statement replay is idempotent. Refusals of record: unbacked or unknown ticket 404; wrong signer 403; tampered statement 403; stale timestamp 403; bad receiver 400; over-remaining 422; pay on a spent ticket 409.

### A.5 Tier B issuance and melt bodies

```
POST /v1/etickets/issue
  ticket-backed: { "backing": "ticket", "denom": <class>, "blinded": <value>,
                   "ticket_pubkey": "...", "timestamp": <unix ms>,
                   "signature": "<statement signature>" }
  coffer-backed: { "backing": "coffer", "denom": <class>, "blinded": <value>,
                   grant-authenticated }
POST /v1/etickets/redeem
  { "denom": <class>, "epoch": "<month>", "serial": "<64 hex>",
    "signature": "<unblinded signature>", "to_ticket": "<pubkey>" }
POST /v1/etickets/reissue/melt
  { "denom": <class>, "epoch": "<month>", "serial": "<64 hex>",
    "signature": "<unblinded signature>", "credit_hash": "<sha256 hex>" }
POST /v1/etickets/reissue/issue
  { "credit_code": "<hex>", "denom": <class>, "blinded": <value> }
```

Refusals of record: unknown ticket 404; wrong asset 422; spent or redeemed backing 409; wrong signer 403; stale statement 403; insufficient backing 422; policy cap 403; insufficient Coffer balance 422; forged or wrong-serial note 403 (signature_refused); missing denomination-epoch key 403; expired epoch 422 (token_expired); unknown melt destination 404; terminal destination 409; double spend 409 (double_spend); reissue denomination mismatch 400; expired reissue credit 422.

### A.6 Grant bodies

```
POST /v1/grants/nonce  { "wallet": "<pubkey>" }            -> nonce, 10-minute window
POST /v1/grants        { "wallet": "...", "nonce": "...",
                         "signature": "<over shopstream-grant:v1:<wallet>:<nonce>>" }
GET  /v1/grants/me     grant-authenticated                  -> wallet, expiry
POST /v1/grants/revoke { "token": "..." }                   -> same answer for unknown tokens
```

Grant lifetime: 12 hours from issuance, enforced from the record's own expiry field. A new grant revokes the wallet's previous grant.

### A.7 Sendapay slip binary layout

Section 4.6 is the normative table: 2 (version and kind) + 32 (mint) + 8 (amount) + 16 (claim id) + 32 (issuer) + 4 (issued) + 4 (expiry) + 64 (signature) = 162 bytes. Encodings: binary for QR; base64url text (216 characters) for links; JSON (450 to 550 characters) for copy and paste. (SPECIFIED-NOT-BUILT.)

### A.8 Registry record censuses (normative)

- Ticket record: the registry fields of Section 3.1. No secret material, ever; the Round 209 suite asserts the stored record contains none.
- `eticket:key:<denom>:<epoch>`: {n, e, d, created_at}.
- `eticket:spent:<hash>`: {denom, epoch, at}.
- `eticket:agg` per denomination: {issued, redeemed, outstanding_base, issued_ticket, issued_coffer}.
- `eticket:reissue:<credit_hash>`: {denom, epoch, at, expires_at}.
- `eticket:coffer:<owner wallet>`: {coffer_wallet, balance_base, funded_base, drawn_base, policy, period_start, period_spent_base, history[]}, history entries {kind, amount_base, at, signature?}.
- `eticket:funded:<tx signature>`: owner wallet (the one-credit guard).
- Backing-ticket eticket debit entry: {signature, kind: "eticket_issue", denom_class, amount_base, at}.
- Melt credit entry on a ticket: {amount_base, at}.

---

## Appendix B. State transition table

### B.1 Tier A ticket

| From | Event | To | Door |
|---|---|---|---|
| (none) | Create keypair on device | created | device |
| created | Funding transaction final; registry verifies and registers | funded | chain + `POST /v1/tickets` |
| funded | Partial chain claim | partially claimed | chain claim |
| funded | Partial pay leg payment | partially paid | `POST /v1/tickets/<pubkey>/pay` |
| partially claimed | Further partial claim | partially claimed | chain claim |
| partially claimed | Pay leg payment within remainder | partially paid | pay leg |
| partially paid | Further pay leg payment within remainder | partially paid | pay leg |
| partially paid | Chain claim within remainder | partially claimed | chain claim |
| funded, partially claimed, or partially paid | Claim or payment reaching the full principal | spent (if closed by the pay leg) or redeemed (if closed by a full chain sweep) | both rails refuse thereafter |
| any non-terminal | Creator reclaim with retained link | redeemed | chain claim |
| any | Expiry | (no transition; Tier A does not expire) | n/a |
| any | Revocation | (no transition; Tier A has no revoke) | n/a |

Device labels, not transitions: PRINTED (set on the creator's device after a successful print), twin LOCKED presentation (a property of the artifacts, with `locked: true` recorded at registration).

### B.2 Tier B sovereign note

| From | Event | To | Door |
|---|---|---|---|
| (none) | Backed issuance: debit verified, blind signature returned, holder unblinds | issued (held) | `POST /v1/etickets/issue` |
| issued | Handover | issued (held, new holder) | none (no door exists) |
| issued | Melt into a destination ticket | melted | `POST /v1/etickets/redeem` |
| issued | Melt to reissue credit | reissue-credit pending | `POST /v1/etickets/reissue/melt` |
| reissue-credit pending | Receiver issues from credit | issued (held, new note, issuance epoch) | `POST /v1/etickets/reissue/issue` |
| reissue-credit pending | 30 days pass unclaimed | expired (value retired) | clock |
| issued | Epoch month ends | expired | clock; melt refuses 422 |
| melted | Second presentation of the serial | refused (double_spend, 409) | melt and reissue doors |

### B.3 Sendapay slip (SPECIFIED-NOT-BUILT)

| From | Event | To | Door |
|---|---|---|---|
| (none) | Issuer signs; backing check passes; registry records claim id hash | issued | issuer door |
| issued | Transfer | issued (new holder) | none |
| issued | Redemption: registry flip plus issuer-signed payout | redeemed | cash-in door |
| issued | Issuer void, reason recorded | void | issuer door |
| issued | Expiry passes | expired; value returns to issuer free balance | clock |
| redeemed, void, expired | Any further redemption attempt | refused by name (already redeemed, claim void, claim expired) | cash-in door |

---

*End of Bearer Protocol v1.0. Sources of record: TICKETS-PROTOCOL.md sections 1 to 12; CHECKPOINT rounds 208, 209, 210, 212, 213, 214, 215; the Sendapay bearer token design and audit of 2026-11-30; the Sendapay protocol SPEC (non-custodial invariant, closed scope model, no money-out scope); ShopStream CHANGELOG 1.187.0 to 1.189.0 and the v1.189.0 live verification record.*
