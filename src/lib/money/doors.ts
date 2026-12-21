/**
 * The money map. Open this file to see every door.
 * Add a door here before a new payment is wired.
 *
 * keeps "senda": the dollars or USDC stay with Senda.
 * keeps "payee": the wallet pays someone else. Senda does not hold it.
 * keeps "out": the house wallet sends. Devnet only. Not a user deposit.
 */

import { SENDA_SOL, SENDA_USDC } from "@/lib/senda-receive";

export type MoneyDoor = {
  id: string;
  name: string;
  payer: string;
  rail: string;
  lands: string;
  opens: string;
  keeps: "senda" | "payee" | "out";
  plug: "none" | "stripe" | "fee-account";
  file: string;
};

export const MONEY_DOORS: readonly MoneyDoor[] = [
  { id: "grok-usdc", name: "Grok with USDC", payer: "The signed-in wallet", rail: "USDC", lands: SENDA_USDC, opens: "The same amount of Grok on that account", keeps: "senda", plug: "none", file: "src/lib/grok-access.server.ts" },
  { id: "grok-sol", name: "Grok with SOL", payer: "The signed-in wallet", rail: "SOL", lands: SENDA_SOL, opens: "The same amount of Grok on that account", keeps: "senda", plug: "none", file: "src/lib/grok-access.server.ts" },
  { id: "bearer-fee", name: "Bearer fee", payer: "The wallet funding a ticket", rail: "USDC", lands: SENDA_USDC, opens: "The ticket. 0.10% only. The rest stays on the ticket.", keeps: "senda", plug: "none", file: "src/lib/bear-plan.ts" },
  { id: "grok-card", name: "Grok with a card", payer: "A debit or credit card", rail: "Card", lands: "Senda's Stripe", opens: "The same amount of Grok on that account", keeps: "senda", plug: "stripe", file: "src/routes/api/create-checkout-session.ts" },
  { id: "fund-card", name: "Add money with a card", payer: "Apple Pay, card, PayPal, Venmo, or Revolut Pay", rail: "Card", lands: "Senda's Stripe", opens: "Nothing on the wallet. Crypto or Robinhood fills the address.", keeps: "senda", plug: "stripe", file: "src/routes/api/fund-checkout.ts" },
  { id: "card-form", name: "Card form", payer: "A debit or credit card", rail: "Card", lands: "Senda's Stripe", opens: "A paid receipt. No USDC is sent.", keeps: "senda", plug: "stripe", file: "src/components/checkout-form.tsx" },
  { id: "desk-fee", name: "Swap fee", payer: "The wallet on a trade", rail: "USDC", lands: SENDA_USDC, opens: "The trade. Market buy 0.10%. Resting buy 0.05%. Agent trade 0.02%. A sell is free. An env fee wallet overrides the account.", keeps: "senda", plug: "fee-account", file: "src/lib/desk-fee.ts" },
  { id: "markets", name: "Market stake", payer: "The wallet", rail: "USDC", lands: "The house address on that market", opens: "The stake", keeps: "senda", plug: "none", file: "src/components/markets-floor.tsx" },
  { id: "house-rail", name: "House corridor", payer: "The wallet", rail: "USDC", lands: SENDA_USDC, opens: "That corridor. $0.25 to $0.50 plus 25 to 60 bps comes off the credit. It is not a second on-chain transfer.", keeps: "senda", plug: "none", file: "src/components/house-rails-desk.tsx" },
  { id: "invest", name: "Invest", payer: "The wallet", rail: "USDC", lands: "The clearing key on this server", opens: "The margin. Senda holds it until a payout. It is not the payee's wallet.", keeps: "senda", plug: "none", file: "src/routes/invest/index.tsx" },
  { id: "pay", name: "Pay someone", payer: "The wallet", rail: "USDC", lands: "The address they typed", opens: "The send", keeps: "payee", plug: "none", file: "src/components/pay-desk.tsx" },
  { id: "payments", name: "Payments desk", payer: "The wallet", rail: "USDC, SOL, or a token", lands: "The address they typed", opens: "The send", keeps: "payee", plug: "none", file: "src/components/payments-desk.tsx" },
  { id: "work", name: "Work", payer: "The wallet", rail: "USDC", lands: "The gig address", opens: "The gig payment", keeps: "payee", plug: "none", file: "src/components/work-hub.tsx" },
  { id: "store", name: "Store", payer: "The wallet", rail: "USDC", lands: "The store payee", opens: "The product", keeps: "payee", plug: "none", file: "src/components/store-front.tsx" },
  { id: "merchant", name: "Merchant", payer: "The wallet", rail: "USDC", lands: "The merchant", opens: "The charge", keeps: "payee", plug: "none", file: "src/components/merchant-desk.tsx" },
  { id: "invoice", name: "Invoice", payer: "The wallet", rail: "USDC", lands: "The invoice address", opens: "The invoice", keeps: "payee", plug: "none", file: "src/components/invoice-desk.tsx" },
  { id: "accept", name: "Accept", payer: "The wallet", rail: "USDC", lands: "The address they typed", opens: "The send", keeps: "payee", plug: "none", file: "src/components/accept-desk.tsx" },
  { id: "agent-send", name: "Agent send", payer: "The wallet the person signs", rail: "USDC", lands: "The address on the order", opens: "The send. A chat send pays that address. A purse top-up pays the clearing key. The bearer key is not this key.", keeps: "payee", plug: "none", file: "src/components/agent-floor.tsx" },
  { id: "launch", name: "Launch", payer: "The wallet", rail: "USDC", lands: "The launch legs", opens: "The mint transaction", keeps: "payee", plug: "none", file: "src/components/launch-desk.tsx" },
  { id: "contracts", name: "Contracts", payer: "The wallet", rail: "USDC on Solana or another chain", lands: "The contract address", opens: "The contract payment", keeps: "payee", plug: "none", file: "src/components/contracts-page.tsx" },
  { id: "cards", name: "Linked cards", payer: "The wallet", rail: "USDC or SOL", lands: "The address on the card", opens: "The card send", keeps: "payee", plug: "none", file: "src/components/card-use.tsx" },
  { id: "onramp", name: "Stripe onramp", payer: "A card, through Stripe", rail: "Card to USDC", lands: "The Solana address on the session", opens: "USDC from Stripe. Stripe has to have the onramp turned on.", keeps: "payee", plug: "stripe", file: "src/lib/stripe-onramp.ts" },
  { id: "payout", name: "Stripe payout", payer: "Senda's Stripe balance", rail: "USDC", lands: "The address on the payout", opens: "A USDC payout. Needs the financial account as well as the secret.", keeps: "out", plug: "stripe", file: "src/lib/stripe-payout.ts" },
  { id: "issuing", name: "Issued card", payer: "Senda's Stripe", rail: "Card", lands: "A virtual card, if Issuing is on", opens: "The card. Nothing is charged by creating it.", keeps: "senda", plug: "stripe", file: "src/lib/stripe-issue.ts" },
  { id: "house-out", name: "House send", payer: "The house key on the server", rail: "Devnet USDC, $0.01 to $5", lands: "The address it was told", opens: "A devnet transfer. Not a mainnet deposit.", keeps: "out", plug: "none", file: "src/lib/house-send.ts" },
  { id: "mayan", name: "Mayan", payer: "The wallet", rail: "USDC", lands: "4mwAnghwCjCEe9FaMQxEx6B1hmfrXwwPjoeq9MyGG4fF", opens: "The bridge quote. 8 bps. Not the desk fee account.", keeps: "senda", plug: "none", file: "src/lib/mayan-quote.ts" },
];

export function moneyDoor(id: string): MoneyDoor | undefined {
  return MONEY_DOORS.find((door) => door.id === id);
}
