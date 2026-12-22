export type SolanaAddressClassification = {
  address: string;
  onCurve: boolean;
  classification: "on-curve-ed25519" | "off-curve-pda-or-pq-wallet";
  couldBePda: boolean;
  couldBeMlDsaWallet: boolean;
};
export declare function classifySolanaAddress(address: string, opts: { onCurve: boolean }): SolanaAddressClassification;
