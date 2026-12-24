/**
 * Native Senda Solana v2 wire inspection and packet-size validation.
 *
 * Wire layout observed on Solana Edgenet (Agave 5.0.0-alpha.2):
 * - Legacy / v0: [compact-u16 sigCount][sig0 (64 B)]...[message]
 * - Version 2:   [0x82][message][typed signatures...]
 *   where each typed signature starts with a scheme byte:
 *   - 0x00 (Ed25519):   1 byte scheme + 64 bytes signature = 65 bytes
 *   - 0x01 (ML-DSA-44): 1 byte scheme + 1 byte bump (0xfe) + 1,312 bytes pubkey + 2,420 bytes sig = 3,734 bytes
 */

import { PACKET_LIMITS, V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES, V2_WIRE } from "./edgenet-params.mjs";

export function isV2WireTransaction(wire) {
  return wire instanceof Uint8Array && wire.length > 0 && wire[0] === V2_WIRE.versionByte;
}

/**
 * Inspect a signed wire transaction without assuming signatures sit at offset 0.
 * Returns version classification and whether the first 64 bytes are a legacy signature.
 */
export function inspectWireTransaction(wire) {
  if (!(wire instanceof Uint8Array) || wire.length < 64) {
    throw new Error("Signed transaction is malformed.");
  }
  if (wire[0] === V2_WIRE.versionByte) {
    return {
      version: 2,
      byteLength: wire.length,
      signaturesAtEnd: true,
      fits4Kb: wire.length <= PACKET_LIMITS.intermediateBytes,
      fits8Kb: wire.length <= PACKET_LIMITS.v2CurrentBytes,
      fits12Kb: wire.length <= PACKET_LIMITS.v2FutureBytes,
    };
  }
  // Legacy or v0: compact-u16 signature count followed by count * 64-byte Ed25519 signatures.
  let count = 0;
  let shift = 0;
  let offset = 0;
  for (;;) {
    if (offset >= 3 || offset >= wire.length) throw new Error("Signed transaction is malformed.");
    const byte = wire[offset++];
    count |= (byte & 0x7f) << shift;
    if (!(byte & 0x80)) break;
    shift += 7;
  }
  const msgStart = offset + count * 64;
  if (count < 1 || wire.length <= msgStart) throw new Error("Signed transaction has no signature.");
  const msgPrefix = wire[msgStart];
  const version = (msgPrefix & 0x80) !== 0 ? msgPrefix & 0x7f : "legacy";
  return {
    version,
    byteLength: wire.length,
    signatureCount: count,
    firstSignatureOffset: offset,
    signaturesAtEnd: false,
    fits4Kb: wire.length <= PACKET_LIMITS.intermediateBytes,
    fits8Kb: wire.length <= PACKET_LIMITS.v2CurrentBytes,
    fits12Kb: wire.length <= PACKET_LIMITS.v2FutureBytes,
  };
}

/**
 * Inspect the trailing typed signature in a v2 wire transaction when a single typed signature
 * is appended at the end (such as single-signer ML-DSA-44 or Ed25519 v2 transactions).
 */
export function inspectTrailingV2Signature(wire) {
  if (!isV2WireTransaction(wire)) return null;
  if (wire.length >= V2_WIRE.mlDsa44TypedSignatureBytes + 1) {
    const start = wire.length - V2_WIRE.mlDsa44TypedSignatureBytes;
    if (wire[start] === V2_WIRE.mlDsa44SchemeByte) {
      return {
        scheme: "ml-dsa-44",
        schemeByte: wire[start],
        bump: wire[start + 1],
        offset: start,
        totalBytes: V2_WIRE.mlDsa44TypedSignatureBytes,
        publicKeyBytes: V2_WIRE.mlDsa44PublicKeyBytes,
        signatureBytes: V2_WIRE.mlDsa44SignatureBytes,
      };
    }
  }
  if (wire.length >= V2_WIRE.ed25519TypedSignatureBytes + 1) {
    const start = wire.length - V2_WIRE.ed25519TypedSignatureBytes;
    if (wire[start] === V2_WIRE.ed25519SchemeByte) {
      return {
        scheme: "ed25519",
        schemeByte: wire[start],
        offset: start,
        totalBytes: V2_WIRE.ed25519TypedSignatureBytes,
        signatureBytes: V2_WIRE.ed25519SignatureBytes,
      };
    }
  }
  return null;
}

/**
 * Validate decoded transaction packet size.
 * Legacy/v0 transactions keep the 1,232-byte mainnet cap.
 * Version 2 transactions (0x82 prefix) allow up to maxV2Bytes (default 8,192 B; 12,288 B planned Feb 2027).
 */
export function validateTransactionPacketSize(wire, { maxV2Bytes = PACKET_LIMITS.v2CurrentBytes } = {}) {
  if (!(wire instanceof Uint8Array) || wire.length < 64) {
    throw new Error("Unexpected transaction packet size");
  }
  const limit = isV2WireTransaction(wire) ? maxV2Bytes : PACKET_LIMITS.legacyMainnetBytes;
  if (wire.length > limit) {
    throw new Error("Unexpected transaction packet size");
  }
  return wire;
}

/**
 * Default v2 execution-limits config Senda builders should pass when constructing v2 transactions.
 * Prevents MaxLoadedAccountsDataSizeExceeded on ATA-creating checkouts (failed at 256 KiB on Edgenet).
 */
export function v2TransactionConfig(overrides = {}) {
  const loadedAccountsDataSizeLimit =
    Number.isInteger(overrides.loadedAccountsDataSizeLimit) && overrides.loadedAccountsDataSizeLimit > 0
      ? overrides.loadedAccountsDataSizeLimit
      : V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES;
  return {
    version: 2,
    loadedAccountsDataSizeLimit,
    computeUnitLimit: overrides.computeUnitLimit ?? 200_000,
    ...(overrides.priorityFeeMicroLamports != null
      ? { priorityFeeMicroLamports: overrides.priorityFeeMicroLamports }
      : {}),
  };
}
