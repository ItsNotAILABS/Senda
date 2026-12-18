/** A card or a system the person brought. We keep a name, a last four, and an address. Never a full number. */

import { PublicKey } from "@solana/web3.js";

export type BroughtKind = "card" | "system";
export type BroughtAsset = "USDC" | "SOL";

export type Brought = {
  id: string;
  kind: BroughtKind;
  name: string;
  network: string;
  last4: string;
  asset: BroughtAsset;
  address: string;
};

const PAN = /\d(?:[ -]*\d){12,18}/;

export function bring(input: {
  kind: BroughtKind;
  name: string;
  network: string;
  last4?: string;
  asset: BroughtAsset;
  address: string;
}): Brought | { error: string } {
  const name = input.name.replace(/\s+/g, " ").trim();
  const network = input.network.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 40) return { error: "Name it in a few words." };
  if (network.length < 2 || network.length > 32) return { error: "Name the network. Visa, their app, or Solana." };
  if (PAN.test(name) || PAN.test(network) || PAN.test(input.last4 || "") || PAN.test(input.address)) {
    return { error: "Do not paste a full card number. Last four only." };
  }
  let last4 = (input.last4 || "").replace(/\D/g, "");
  if (input.kind === "card") {
    if (last4.length !== 4) return { error: "A brought card needs the last four. Not the rest." };
  } else {
    last4 = "";
  }
  if (input.asset !== "USDC" && input.asset !== "SOL") return { error: "This desk can send USDC or SOL." };
  let address = "";
  try {
    address = new PublicKey(input.address.trim()).toBase58();
  } catch {
    return { error: "Paste the Solana address that system is showing." };
  }
  return { id: address.slice(0, 8), kind: input.kind, name, network, last4, asset: input.asset, address };
}

export function sendCap(asset: BroughtAsset, amount: number): string | null {
  if (!(amount > 0)) return "Enter an amount.";
  if (asset === "USDC" && amount > 200_000) return "USDC sends stop at 200,000.";
  if (asset === "SOL" && amount > 20) return "SOL sends stop at 20.";
  return null;
}
