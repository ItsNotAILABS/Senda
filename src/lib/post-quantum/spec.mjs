import {
  EDGENET_CLUSTER,
  MAX_SUPPORTED_TRANSACTION_VERSION,
  PACKET_LIMITS,
  ROADMAP,
  SENDA_MEASURED_SIZES,
  V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES,
  V2_WIRE,
} from "./edgenet-params.mjs";
import { classifyTransactionId } from "./tx-id.mjs";

export function postQuantumSpec(args = {}) {
  const sampleId =
    typeof args?.transactionId === "string" && args.transactionId.trim()
      ? args.transactionId.trim()
      : null;
  return {
    nativeModule: "src/lib/post-quantum",
    cluster: EDGENET_CLUSTER,
    maxSupportedTransactionVersion: MAX_SUPPORTED_TRANSACTION_VERSION,
    transactionIdRules: {
      legacyBase58: "80-90 base58 characters (legacy and v0 transactions)",
      v2Hex: "64 lowercase hex characters (all v2 transactions, including v2 Ed25519 and v2 ML-DSA-44)",
      doNotLookupByJsonSignatures0:
        "Edgenet JSON encoding returns the raw signature in signatures[0] (88 chars for v2 Ed25519, 5,099 chars for ML-DSA-44). Lookups by signatures[0] fail on v2; always use the 64-character hex ID.",
      mixedAddressHistory:
        "getSignaturesForAddress returns both 64-char hex IDs and 80-90 char base58 signatures in the same list. Filters must keep both.",
    },
    wireFormat: V2_WIRE,
    packetLimits: PACKET_LIMITS,
    v2LoadedAccountsDataLimitBytes: V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES,
    addressClassification:
      "Every ML-DSA-44 wallet address is off-curve by design. Off-curve membership alone is not proof of a PDA.",
    walletLogin:
      "Off-chain wallet login stays Ed25519 until Solana wallets define ML-DSA message signing.",
    roadmap: ROADMAP,
    measuredSendaSizes: SENDA_MEASURED_SIZES,
    ...(sampleId ? { inspectedTransactionId: { value: sampleId, kind: classifyTransactionId(sampleId) } } : {}),
  };
}
