# SENDA campaign and Liquify quality release — December 6, 2026

## Public creative
The eight source-independent SVG marketing cards are in `public/marketing/cards/` with a mobile-first gallery in `public/marketing/index.html`. Each card is a standalone 1080 x 1350 vector poster with one message and a caption-copy control in the gallery.

This gallery is a **new repo-native campaign edition**. The founder-approved photographic PNG posters from the ChatGPT creative session are not included in the GitHub commit; do not pretend these vector illustrations are those exact PNG originals. Place the originals in `public/marketing/approved/` only when the original binary assets are uploaded through a verified repository binary-upload workflow. Keep provenance and partner approvals before publication.

## Claims
- **Trade**: Solana wallet signs Jupiter trades. Catalog entries are not liquid fills.
- **Solana Pay**: wallet-signed USDC transfers, not payment-card acceptance.
- **LI.FI**: cross-chain route dependent. A signed transaction is not destination-chain settlement.
- **Liquify**: read-only quotes, raw output ranking only; not guaranteed best execution or TVL.
- **xStocks**: tokenized instruments, not company shares or unrestricted equities brokerage.
- **AI**: research and agent proposals; owner still authorizes wallet signatures.
- **Bitso Mexico**: future rail; no embedded MXN payout, no confirmed partnership.
- **Cards**: concept until an issuer-backed program is active. No fake Mastercard completion.

## Liquify quote integrity
`assessLiquifyComparison` rejects contract mismatches, invalid amount/pair, stale (>15s), future (>2s), duplicated, malformed, cached-too-long (>3s), and mismatched venue observations. It uses integer `BigInt` for exact raw unit ranking, never price floats. Only a validated quote can appear as top indicative output. No route => empty, not synthetic liquidity.

## Verification
`node --test scripts/liquify-quality.test.mjs`
`npm run typecheck`
`npm run build:dev`
Live provider & wallet execution QA remain required before claiming LIVE. The server comparison stays disabled unless `SENDA_LIQUIFY_V2_ENABLED=true`.
