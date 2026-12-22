/**
 * Recorded public Solana Edgenet (Agave 5.0.0-alpha.2) post-quantum parameters
 * and Senda compatibility constants.
 *
 * Measured firsthand against https://edgenet.solana.com on Dec 22, 2026.
 * Public protocol parameters only; no keys or secrets.
 */

export const EDGENET_CLUSTER = Object.freeze({
  rpcEndpoint: "https://edgenet.solana.com",
  solanaCoreVersion: "5.0.0-alpha.2",
  featureSet: 1495167912,
  genesisHash: "wnK3YuJPu95kQmNkCsSNZVphQBANPDxqXVrwBQndFWk",
  measuredDate: "2026-12-22",
  expectedClusterClose: "2026-12-24",
});

/** Highest transaction version Senda RPC readers request (legacy, v0, and v2). */
export const MAX_SUPPORTED_TRANSACTION_VERSION = 2;

/** Solana v2 wire format constants (SIMD-0759 / Agave 5.0.0-alpha.2). */
export const V2_WIRE = Object.freeze({
  versionByte: 0x82,
  ed25519SchemeByte: 0x00,
  ed25519SignatureBytes: 64,
  ed25519TypedSignatureBytes: 65,
  mlDsa44SchemeByte: 0x01,
  mlDsa44BumpByte: 0xfe,
  mlDsa44PublicKeyBytes: 1312,
  mlDsa44SignatureBytes: 2420,
  mlDsa44TypedSignatureBytes: 3734,
  /** Extra bytes per ML-DSA-44 signer compared to a v2 Ed25519 signer (3734 - 65). */
  mlDsa44DeltaOverEd25519Bytes: 3669,
  /** Base58 length of raw ML-DSA-44 signature returned in JSON encoding signatures[0]. */
  mlDsa44JsonSignatureBase58Length: 5099,
});

/** Solana packet limits across current mainnet and the 2027 post-quantum roadmap. */
export const PACKET_LIMITS = Object.freeze({
  legacyMainnetBytes: 1232,
  intermediateBytes: 4096,
  /** Edgenet & planned January 2027 packet limit; fits every single-signer Senda shape. */
  v2CurrentBytes: 8192,
  /** Planned February 2027 limit; required when two ML-DSA-44 signers sign the largest Senda batch (~8,313 B). */
  v2FutureBytes: 12288,
  /** Base64 ceiling for 8,192-byte v2 transactions (ceil(8192/3)*4 = 10,924; padded to 11,200). */
  v2CurrentBase64MaxChars: 11200,
  /** Base64 ceiling for 12,288-byte v2 transactions (ceil(12288/3)*4 = 16,384; padded to 16,600). */
  v2FutureBase64MaxChars: 16600,
});

/**
 * Minimum recommended loaded-accounts-data-size limit for v2 Senda transactions.
 * On Edgenet, a USDC checkout creating a destination ATA failed at 256 KiB
 * (MaxLoadedAccountsDataSizeExceeded) and finalized at 10 MiB.
 */
export const V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES = 10 * 1024 * 1024;
export const V2_FAILED_ATA_LOADED_ACCOUNTS_DATA_LIMIT_BYTES = 256 * 1024;

export const ROADMAP = Object.freeze({
  packetLimit8KbTarget: "2027-01",
  packetLimit12KbAndMlDsa44Target: "2027-02",
  baseFeePerSignatureLamports: 5000,
});

/** Firsthand serialized & landed Senda transaction sizes on Edgenet (bytes). */
export const SENDA_MEASURED_SIZES = Object.freeze([
  { shape: "SOL transfer", legacyEd25519: 215, v2Ed25519: 229, v2MlDsa44: 3898, landed: true },
  { shape: "x402 exact USDC payment", legacyEd25519: 323, v2Ed25519: 338, v2MlDsa44: 4007, landed: false },
  { shape: "USDC checkout (test mint, no memo ref)", legacyEd25519: 423, v2Ed25519: 439, v2MlDsa44: 4108, landed: true },
  { shape: "USDC checkout + new dest ATA (test mint, no memo ref)", legacyEd25519: null, v2Ed25519: null, v2MlDsa44: 4215, landed: true },
  { shape: "USDC checkout (with memo reference)", legacyEd25519: 456, v2Ed25519: 472, v2MlDsa44: 4141, landed: false },
  { shape: "USDC checkout + new dest ATA (with memo reference)", legacyEd25519: 562, v2Ed25519: 579, v2MlDsa44: 4248, landed: false },
  { shape: "USDC checkout + new ATA + desk fee", legacyEd25519: 611, v2Ed25519: 629, v2MlDsa44: 4298, landed: false },
  { shape: "USDC batch (2 payments, existing ATAs)", legacyEd25519: 372, v2Ed25519: 388, v2MlDsa44: 4057, landed: false },
  { shape: "USDC batch (2 payments, new ATAs)", legacyEd25519: 520, v2Ed25519: 538, v2MlDsa44: 4207, landed: false },
  { shape: "USDC batch (6 payments, existing ATAs)", legacyEd25519: 568, v2Ed25519: 588, v2MlDsa44: 4257, landed: false },
  { shape: "USDC batch (6 payments, new ATAs)", legacyEd25519: 884, v2Ed25519: 910, v2MlDsa44: 4579, landed: false },
  { shape: "Agent treasury v3 spend_to", legacyEd25519: 424, v2Ed25519: 438, v2MlDsa44: 4107, landed: false },
  { shape: "Sponsored SOL transfer (ML-DSA-44 payer + Ed25519 sender)", legacyEd25519: null, v2Ed25519: null, v2MlDsa44: 3995, landed: false },
]);
