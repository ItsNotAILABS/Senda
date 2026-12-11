/** A second Solana address. Money parked there is not the trading balance. This file never holds a key. */

import { PublicKey } from "@solana/web3.js";

const KEY = "senda.vault.park.v1";

export const VAULT_REFUSAL = "This address is the vault. It does not trade. Switch to the trading wallet.";

export type VaultPark = {
  address: string;
  label: string;
  /** Trading wallet that last sent here. A return goes to this address. Not a key. */
  trading?: string;
};

export function solAddress(raw: string): string {
  try {
    return new PublicKey(raw.trim()).toBase58();
  } catch {
    throw new Error("That is not a Solana address.");
  }
}

export function sameAddress(a: string, b: string): boolean {
  const x = a.trim();
  const y = b.trim();
  if (!x || !y) return false;
  if (x === y) return true;
  try {
    return new PublicKey(x).equals(new PublicKey(y));
  } catch {
    return false;
  }
}

export function readPark(): VaultPark | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "") as Partial<VaultPark>;
    if (!raw || typeof raw.address !== "string" || raw.address.length < 32) return null;
    const address = solAddress(raw.address);
    const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 32) : "Vault";
    let trading: string | undefined;
    if (typeof raw.trading === "string" && raw.trading.length >= 32) {
      try {
        const next = solAddress(raw.trading);
        if (!sameAddress(next, address)) trading = next;
      } catch {
        trading = undefined;
      }
    }
    return trading ? { address, label, trading } : { address, label };
  } catch {
    return null;
  }
}

export function writePark(input: { address: string; label: string; trading?: string }): VaultPark {
  const address = solAddress(input.address);
  const label = input.label.trim().slice(0, 32) || "Vault";
  let trading: string | undefined;
  if (input.trading?.trim()) {
    const next = solAddress(input.trading);
    if (!sameAddress(next, address)) trading = next;
  }
  const row: VaultPark = trading ? { address, label, trading } : { address, label };
  if (typeof window !== "undefined") window.localStorage.setItem(KEY, JSON.stringify(row));
  return row;
}

/** Throws when this address is the park. A different trading wallet is left alone. */
export function refuseVaultAddress(address: string): void {
  const park = readPark();
  if (!park?.address || !address.trim()) return;
  if (sameAddress(park.address, address)) throw new Error(VAULT_REFUSAL);
}

/** The vault signing back to the saved trading wallet. Any other spend of the park is refused. */
export function isVaultReturn(owner: string, to: string): boolean {
  const park = readPark();
  if (!park?.trading) return false;
  return sameAddress(park.address, owner) && sameAddress(park.trading, to);
}
