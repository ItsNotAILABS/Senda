/**
 * Post-quantum-aware Solana address classification.
 *
 * Every ML-DSA-44 wallet address is off the Ed25519 curve by design, so being off-curve
 * is no longer proof that an address is a Program Derived Address (PDA).
 */

export function classifySolanaAddress(address, { onCurve }) {
  const isOnCurve = Boolean(onCurve);
  return {
    address,
    onCurve: isOnCurve,
    classification: isOnCurve ? "on-curve-ed25519" : "off-curve-pda-or-pq-wallet",
    couldBePda: !isOnCurve,
    couldBeMlDsaWallet: !isOnCurve,
  };
}
