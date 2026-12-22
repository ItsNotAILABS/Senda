export declare const EDGENET_CLUSTER: Readonly<{
  rpcEndpoint: string;
  solanaCoreVersion: string;
  featureSet: number;
  genesisHash: string;
  measuredDate: string;
  expectedClusterClose: string;
}>;
export declare const MAX_SUPPORTED_TRANSACTION_VERSION: 2;
export declare const V2_WIRE: Readonly<{
  versionByte: number;
  ed25519SchemeByte: number;
  ed25519SignatureBytes: number;
  ed25519TypedSignatureBytes: number;
  mlDsa44SchemeByte: number;
  mlDsa44BumpByte: number;
  mlDsa44PublicKeyBytes: number;
  mlDsa44SignatureBytes: number;
  mlDsa44TypedSignatureBytes: number;
  mlDsa44DeltaOverEd25519Bytes: number;
  mlDsa44JsonSignatureBase58Length: number;
}>;
export declare const PACKET_LIMITS: Readonly<{
  legacyMainnetBytes: number;
  intermediateBytes: number;
  v2CurrentBytes: number;
  v2FutureBytes: number;
  v2CurrentBase64MaxChars: number;
  v2FutureBase64MaxChars: number;
}>;
export declare const V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES: number;
export declare const V2_FAILED_ATA_LOADED_ACCOUNTS_DATA_LIMIT_BYTES: number;
export declare const ROADMAP: Readonly<{
  packetLimit8KbTarget: string;
  packetLimit12KbAndMlDsa44Target: string;
  baseFeePerSignatureLamports: number;
}>;
export declare const SENDA_MEASURED_SIZES: readonly Readonly<{
  shape: string;
  legacyEd25519: number | null;
  v2Ed25519: number | null;
  v2MlDsa44: number;
  landed: boolean;
}>[];
