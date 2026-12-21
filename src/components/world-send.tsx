import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";

/** Official cNGN SPL mint. WrappedCBDC publishes this on docs.cngn.co. */
const CNGN = "3jiqwBQVRC5zRwHyqvnkQurebJ5RNxg3F5fXMwaxgkv8";

type Tab = "Nigeria" | "Africa" | "Americas" | "Europe" | "Asia" | "Cash";

const TABS: Tab[] = ["Nigeria", "Africa", "Americas", "Europe", "Asia", "Cash"];

type Rail = {
  title: string;
  line: string;
  state: "Live" | "Swap" | "Pickup" | "Not on" | "Book";
  to?: string;
  cngn?: boolean;
};

const NIGERIA: Rail[] = [
  {
    title: "USDC to a Solana wallet",
    line: "They already have Phantom, Solflare, or any Solana address. You sign. USDC arrives. No naira app required on their side.",
    state: "Live",
    to: "/payments",
  },
  {
    title: "cNGN, the naira token",
    line: "Swap USDC into cNGN, then send that token the same way. WrappedCBDC issues it. It is a token on Solana, not a credit in OPay.",
    state: "Swap",
    cngn: true,
  },
  {
    title: "Cash out to a Nigerian account",
    line: "You sign USDC. The Nigeria book posts the naira to a 10-digit account. OPay, PalmPay, Kuda, and Moniepoint are names on that account. This row does not call NIP.",
    state: "Book",
    to: "/payments/house",
  },
  {
    title: "Cash, in their hand",
    line: "MoneyGram can turn a USDC payment into a pickup reference. The cash exists when the location pays it out, not when the reference is created.",
    state: "Pickup",
    to: "/payments/payouts",
  },
];

const SEND: Rail[] = [
  { title: "Any Solana address", line: "The send that already works, in every country. USDC leaves this wallet and lands on theirs.", state: "Live", to: "/payments" },
];

const AFRICA: Rail[] = [
  ...SEND,
  { title: "Ghana", line: "USDC to a Solana wallet works. MTN MoMo and a bank credit do not. There is no MoMo key.", state: "Not on" },
  { title: "Kenya", line: "USDC works. M-Pesa does not. A payout into M-Pesa needs a licensed partner that is not connected.", state: "Not on" },
  { title: "South Africa", line: "USDC works. An EFT into a local bank does not.", state: "Not on" },
  { title: "West Africa cash", line: "Wave and Orange Money are not connected. MoneyGram pickup is the cash door that exists.", state: "Pickup", to: "/payments/payouts" },
];

const AMERICAS: Rail[] = [
  ...SEND,
  { title: "United States", line: "USDC on Solana. A bank ACH, Cash App, or Venmo payout is not a send from this wallet.", state: "Live", to: "/payments" },
  { title: "Mexico", line: "USDC on Solana, read in pesos. SPEI stays in their bank app.", state: "Live", to: "/payments/mexico" },
  { title: "Brazil", line: "You can send USDC. Pix into a Brazilian bank is not connected.", state: "Live", to: "/payments/house" },
  { title: "Argentina, Colombia, Peru", line: "On the house list. You sign USDC. Their local app is still theirs.", state: "Live", to: "/payments/house" },
  { title: "Canada", line: "USDC works. Interac e-Transfer is not connected.", state: "Not on" },
  { title: "Cash pickup", line: "MoneyGram, where they have a location. A reference is not cash until they pay it out.", state: "Pickup", to: "/payments/payouts" },
];

const EUROPE: Rail[] = [
  ...SEND,
  { title: "United Kingdom", line: "Revolut can fund or withdraw on their own link. Faster Payments from Senda is not connected.", state: "Live", to: "/revolut" },
  { title: "Eurozone", line: "USDC works. A SEPA credit is not connected. Revolut is the door that already runs.", state: "Live", to: "/revolut" },
  { title: "The same balance, in euros", line: "The coins do not change. The screen can read them in euros.", state: "Live", to: "/payments/exchange" },
];

const ASIA: Rail[] = [
  ...SEND,
  { title: "Philippines", line: "USDC to a Solana wallet works. GCash and Maya are not connected.", state: "Not on" },
  { title: "India", line: "USDC works. UPI is not connected.", state: "Not on" },
  { title: "Indonesia", line: "USDC works. A local bank or e-wallet payout is not connected.", state: "Not on" },
  { title: "Japan, Singapore, UAE", line: "USDC to a wallet they already hold. A local bank payout is not connected in any of these.", state: "Live", to: "/payments" },
];

const CASH: Rail[] = [
  { title: "MoneyGram", line: "A pickup reference in the countries they cover. Configured when the production key is on. Until then the door says so.", state: "Pickup", to: "/payments/payouts" },
  { title: "A bank payout", line: "ACH, NIP, SPEI, and Pix need a licensed pay-in partner. The partner is named on the map. A missing key stays off.", state: "Not on", to: "/liquify" },
];

const BOOKS: Record<Tab, Rail[]> = {
  Nigeria: NIGERIA,
  Africa: AFRICA,
  Americas: AMERICAS,
  Europe: EUROPE,
  Asia: ASIA,
  Cash: CASH,
};

const CHIP: Record<Rail["state"], string> = {
  Live: "bg-[#d6ff4a] text-[#10140a]",
  Swap: "bg-white text-[#10140a]",
  Pickup: "bg-white/15 text-white",
  Book: "bg-white text-[#10140a]",
  "Not on": "bg-white/8 text-white/45",
};

function Row({ rail, onCngn }: { rail: Rail; onCngn: () => void }) {
  const body = (
    <>
      <span className="flex items-start justify-between gap-3">
        <span className="text-[15px] font-semibold tracking-tight">{rail.title}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${CHIP[rail.state]}`}>{rail.state}</span>
      </span>
      <span className="mt-1 block text-[13px] leading-relaxed text-white/55">{rail.line}</span>
    </>
  );
  if (rail.cngn) {
    return (
      <button type="button" onClick={onCngn} className="glass-dark block w-full rounded-2xl px-4 py-3 text-left">
        {body}
      </button>
    );
  }
  if (!rail.to) {
    return <div className="glass-dark rounded-2xl px-4 py-3">{body}</div>;
  }
  return (
    <Link to={rail.to} className="glass-dark block rounded-2xl px-4 py-3">
      {body}
    </Link>
  );
}

/** International money, with Nigeria first. A row is live only when the send already exists. */
export function WorldSend() {
  const [tab, setTab] = useState<Tab>("Nigeria");
  const navigate = useNavigate();
  const rows = BOOKS[tab];
  const openCngn = () => {
    try {
      sessionStorage.setItem("senda.swap.recv", CNGN);
    } catch {
      /* private mode still opens Swap */
    }
    void navigate({ to: "/wallet" });
  };
  return (
    <main className="space-y-4 px-3 py-3">
      <header>
        <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">World</p>
        <h1 className="mt-1 text-[28px] leading-none font-semibold tracking-tight">Send it where they already are.</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/55">USDC to a Solana wallet works everywhere on this page. Nigeria cash-out is the second book, not this list. A local app is on only when that rail is actually connected.</p>
      </header>
      <div className="flex gap-1 overflow-x-auto rounded-full bg-white/8 p-1">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setTab(name)}
            className={`min-h-9 shrink-0 rounded-full px-3 text-[12px] font-semibold ${tab === name ? "bg-white text-[#10140a]" : "text-white/55"}`}
          >
            {name}
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {rows.map((rail) => (
          <li key={rail.title}>
            <Row rail={rail} onCngn={openCngn} />
          </li>
        ))}
      </ul>
      {tab === "Nigeria" ? (
        <p className="px-1 text-[11px] leading-relaxed text-white/35">cNGN mint {CNGN.slice(0, 4)}…{CNGN.slice(-4)}. Published by the issuer. A quote still has to come back before the swap is signed.</p>
      ) : null}
    </main>
  );
}
