export type WireInspection = {
  version: "legacy" | number;
  byteLength: number;
  signatureCount?: number;
  firstSignatureOffset?: number;
  signaturesAtEnd: boolean;
  fits4Kb: boolean;
  fits8Kb: boolean;
  fits12Kb: boolean;
};
export type TrailingV2Signature =
  | {
      scheme: "ml-dsa-44";
      schemeByte: number;
      bump: number;
      offset: number;
      totalBytes: number;
      publicKeyBytes: number;
      signatureBytes: number;
    }
  | {
      scheme: "ed25519";
      schemeByte: number;
      offset: number;
      totalBytes: number;
      signatureBytes: number;
    };
export declare function isV2WireTransaction(wire: Uint8Array): boolean;
export declare function inspectWireTransaction(wire: Uint8Array): WireInspection;
export declare function inspectTrailingV2Signature(wire: Uint8Array): TrailingV2Signature | null;
export declare function validateTransactionPacketSize(wire: Uint8Array, opts?: { maxV2Bytes?: number }): Uint8Array;
export declare function v2TransactionConfig(overrides?: {
  loadedAccountsDataSizeLimit?: number;
  computeUnitLimit?: number;
  priorityFeeMicroLamports?: number;
}): {
  version: 2;
  loadedAccountsDataSizeLimit: number;
  computeUnitLimit: number;
  priorityFeeMicroLamports?: number;
};
