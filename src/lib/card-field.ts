/** Issuer terms from the field sheet, and the chains this desk can already sign. The fee is theirs. This desk does not keep it. */

export type CardChain = "solana" | "Ethereum" | "Base" | "BNB";

export type CardLane = { chain: CardChain; asset: "USDC" | "SOL"; cap: number };

export type FieldCard = {
  id: string;
  name: string;
  network: string;
  kyc: string;
  kind: string;
  fees: string;
  takeaway: string;
  lanes: CardLane[];
  closed?: string;
  warning?: string;
};

const USDC = (chain: CardChain, cap = 5000): CardLane => ({ chain, asset: "USDC", cap });

export const FIELD_CARDS: FieldCard[] = [
  {
    id: "privacy-gateway",
    name: "Privacy Gateway",
    network: "Visa",
    kyc: "No-KYC claimed. A name and email are required.",
    kind: "Virtual. Hybrid wallet. A load cannot come back as crypto.",
    fees: "Issue $60 once. Top-up 3.5% a reload. Monthly $0. Limit $10,000 a month.",
    takeaway: "The sheet never names the chain, so this desk will not guess one.",
    lanes: [],
    closed: "No chain is named. A send on the wrong chain would not be a top-up.",
  },
  {
    id: "fasqon",
    name: "Fasqon",
    network: "Mastercard",
    kyc: "KYC required.",
    kind: "Not live.",
    fees: "Issue, FX, and limits are not disclosed. Cashback up to 5% is advertised.",
    takeaway: "Pre-launch. There is nothing to fund.",
    lanes: [],
    closed: "Fasqon is not live.",
  },
  {
    id: "mpay",
    name: "MPay",
    network: "Visa",
    kyc: "No-KYC claimed for most users. Some services may still ask.",
    kind: "Virtual. Non-custodial. Google Pay on their side.",
    fees: "Not disclosed until after sign-up. It is taken by them, not by this desk.",
    takeaway: "SOL on Solana. USDC on Ethereum, Base, and BNB. Not Solana USDC.",
    lanes: [{ chain: "solana", asset: "SOL", cap: 20 }, USDC("Ethereum"), USDC("Base"), USDC("BNB")],
    warning: "Their fee is hidden until you have an account. This send is the full amount.",
  },
  {
    id: "offgrid",
    name: "Offgrid",
    network: "Visa Signature",
    kyc: "No-KYC claimed. The issuer is not named.",
    kind: "Virtual. Activates after funding.",
    fees: "Register $0. ATM 0.2%. Monthly 0.5%. Tiers from $49 a year.",
    takeaway: "Crypto is claimed. The chain is not.",
    lanes: [],
    closed: "No Solana, Ethereum, Base, or BNB deposit is named.",
  },
  {
    id: "maxswap",
    name: "MaxSwap",
    network: "Visa and Mastercard",
    kyc: "KYC required.",
    kind: "Virtual. Valid 2 years.",
    fees: "Issue from $50. FX 0.6%. Top-up 4.5% plus $1.",
    takeaway: "Priced, and not a chain this desk signs.",
    lanes: [],
    closed: "No deposit chain is named.",
  },
  {
    id: "pintopay",
    name: "Pintopay",
    network: "Visa",
    kyc: "KYC required.",
    kind: "Virtual and physical.",
    fees: "Issue $35. Top-up 2.5%.",
    takeaway: "TRON only.",
    lanes: [],
    closed: "Pintopay tops up on TRON. This desk does not sign TRON.",
  },
  {
    id: "trocador",
    name: "Trocador",
    network: "Prepaid Mastercard",
    kyc: "No ID upload. Not anonymous.",
    kind: "Prepaid. $25 to $1,500.",
    fees: "Issue 3% plus $2. Purchase $0.60. Monthly $5. FX 2.75%.",
    takeaway: "A prepaid. No chain is named.",
    lanes: [],
    closed: "No deposit chain is named.",
  },
  {
    id: "sovrae",
    name: "Sovrae",
    network: "Visa and Mastercard",
    kyc: "Pre-verified.",
    kind: "Virtual $89. Physical $349.",
    fees: "Top-up 2% virtual, 1.5% physical. The sheet disagrees with itself on price.",
    takeaway: "Buy it from them. No chain is named.",
    lanes: [],
    closed: "No deposit chain is named, and the sheet conflicts.",
  },
  {
    id: "solcard",
    name: "SolCard",
    network: "Visa and Mastercard",
    kyc: "Virtual is no-ID. Platinum asks for KYC.",
    kind: "Virtual and platinum. SC Payments Ltd, Hong Kong.",
    fees: "Virtual top-up 5% plus $10. Limit $10,000 a month. Inactivity up to 10% a month after 90 days.",
    takeaway: "Solana USDC or SOL, to the address their app shows.",
    lanes: [USDC("solana", 10_000), { chain: "solana", asset: "SOL", cap: 20 }],
    warning: "They may keep 5% plus $10. After 90 idle days the sheet says the balance can fall up to 10% a month. This desk cannot pull it back.",
  },
  {
    id: "laso",
    name: "Laso",
    network: "Visa and Mastercard",
    kyc: "Non-reloadable: no ID. Reloadable: enhanced KYC.",
    kind: "Prepaid.",
    fees: "Non-reloadable limit $1,000. FX 2% on non-USD.",
    takeaway: "A prepaid balance, not a crypto send.",
    lanes: [],
    closed: "Laso is a prepaid card, not a chain deposit.",
  },
  {
    id: "goblin",
    name: "Goblin",
    network: "Mastercard and Visa",
    kyc: "Physical is advertised no-KYC. Documents may still be required.",
    kind: "Physical package $350.",
    fees: "Top-up 3.5%. Minimum load $100. No refund after a successful load.",
    takeaway: "The load chain is not named.",
    lanes: [],
    closed: "No deposit chain is named. A load does not come back.",
  },
];

export function fieldCard(id: string): FieldCard | undefined {
  return FIELD_CARDS.find((row) => row.id === id);
}

export function quoteCard(
  id: string,
  chain: string,
  amount: number,
  asset?: string,
):
  | { ok: true; name: string; chain: CardChain; asset: "USDC" | "SOL"; cap: number; fee: number | null; feeLine: string; warning: string }
  | { ok: false; error: string } {
  const card = fieldCard(id);
  if (!card) return { ok: false, error: "That card is not on this sheet." };
  if (card.closed || card.lanes.length === 0) return { ok: false, error: card.closed || "That card has no chain here." };
  const lanes = card.lanes.filter((row) => row.chain === chain);
  const lane = (asset ? lanes.find((row) => row.asset === asset) : lanes[0]) || null;
  if (!lane) return { ok: false, error: `${card.name} does not take ${asset || "that"} on ${chain} from this desk.` };
  if (!(amount > 0) || amount > lane.cap) return { ok: false, error: `Send up to ${lane.cap} ${lane.asset}.` };
  const fee = id === "solcard" ? Math.round((amount * 0.05 + 10) * 100) / 100 : null;
  const feeLine = fee == null ? "Their fee is not on the sheet. This send is the full amount." : `They may keep $${fee.toFixed(2)} of this. The transaction is still the full ${amount} ${lane.asset}.`;
  return { ok: true, name: card.name, chain: lane.chain, asset: lane.asset, cap: lane.cap, fee, feeLine, warning: card.warning || "" };
}
