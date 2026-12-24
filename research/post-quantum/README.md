# Senda Post-Quantum Research (Solana Edgenet ML-DSA-44)

Firsthand measurements and public RPC evidence captured against Solana Edgenet (`https://edgenet.solana.com`, Agave `5.0.0-alpha.2`, feature-set `1495167912`, genesis `wnK3YuJPu95kQmNkCsSNZVphQBANPDxqXVrwBQndFWk`) on December 22, 2026.

No private keys, seeds, or RPC secrets are stored here. Only public protocol parameters, serialized/landed wire fixtures, and read-only JSON-RPC responses are committed.

## Layout

- `edgenet-rpc-snapshot.json` — Live public read-only JSON-RPC snapshot (`getHealth`, `getVersion`, `getGenesisHash`, `getEpochInfo`, `getSlot`, `getMinimumBalanceForRentExemption`, `getTransaction` in `json` and `base64` encodings, `maxSupportedTransactionVersion: 0` rejection proof, `signatures[0]` lookup failure proofs, and mixed `getSignaturesForAddress` history).
- `results/REPORT.md` — Full Edgenet spike report.
- `results/sizes.json` — Computed wire sizes across 11 Senda transaction shapes (legacy Ed25519, v2 Ed25519, v2 ML-DSA-44).
- `results/landed.json` — Landed SOL transfer transactions (legacy Ed25519, v2 Ed25519, v2 ML-DSA-44).
- `results/landed-checkout.json` — Landed USDC-layout checkout transactions (legacy Ed25519, v2 Ed25519, v2 ML-DSA-44, and v2 ML-DSA-44 + new destination ATA).
- `fixtures/` — Real serialized/landed wire transactions (`.b64`) used directly by Senda's post-quantum unit test suite (`scripts/post-quantum.test.mjs`).
- `scripts/` — Measurement scripts (`spike.mjs`, `land-checkout.mjs`, `package.json`).

## Native Senda Integration

The protocol constants, opaque transaction ID helpers, v2 wire parser, packet-size validator, and off-curve address classifier live in `src/lib/post-quantum/`.

Documentation and the full research white paper live in `docs/post-quantum/`.
