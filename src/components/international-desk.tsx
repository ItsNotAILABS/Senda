import { Link } from "@tanstack/react-router";

const LATAM = [
  { to: "/payments/mexico", title: "Mexico", line: "USDC on Solana, quoted in pesos. Bitso sells to MXN. SPEI stays in their app." },
  { to: "/payments/house", title: "House corridors", line: "Mexico, Guatemala, El Salvador, Brazil, Colombia, Argentina, Peru. You still sign USDC." },
  { to: "/liquify", title: "The map", line: "Which rail is in the code, and which one is only researched." },
] as const;

const AFRICA = [
  { to: "/payments/house", title: "Nigeria", line: "You sign USDC. The Nigeria book posts naira to a 10-digit account. It does not call a bank." },
  { to: "/payments/payouts", title: "Cash pickup", line: "MoneyGram’s door. A reference is a pickup. It is not cash until they pay it out." },
] as const;

const ELSE = [
  { to: "/payments/exchange", title: "Dollars, pesos, euros", line: "The same balance, read in more than one currency." },
  { to: "/revolut", title: "Revolut", line: "Fund a wallet, or withdraw, on the link they already run." },
  { to: "/payments/add", title: "Add money", line: "A card, a bank, or USDC already on Solana." },
  { to: "/solana/edges", title: "The hash", line: "Solana stores the instruction. It is not the bank receipt." },
] as const;

function Door({ to, title, line }: { to: "/payments/mexico" | "/payments/house" | "/liquify" | "/payments" | "/payments/payouts" | "/payments/exchange" | "/revolut" | "/payments/add" | "/solana/edges"; title: string; line: string }) {
  return (
    <Link to={to} className="glass-dark block rounded-2xl px-4 py-3">
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-white/50">{line}</p>
    </Link>
  );
}

/** The international doors that already exist. Nothing new is pretended. */
export function InternationalDesk() {
  return (
    <main className="space-y-4 px-3 py-3">
      <header>
        <p className="text-[11px] tracking-[0.16em] text-[#d7e36a] uppercase">International</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">The same USDC. The local rail is named.</h1>
        <p className="mt-2 text-sm text-white/55">Latin America sits with Rosis. The United States sits with the house. Nigeria is the second book. A bank payout is named only on the book that posts it.</p>
      </header>
      <section className="space-y-2">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Latin America</p>
        {LATAM.map((row) => (
          <Door key={row.to} {...row} />
        ))}
      </section>
      <section className="space-y-2">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Africa and cash</p>
        {AFRICA.map((row) => (
          <Door key={row.title} {...row} />
        ))}
      </section>
      <section className="space-y-2">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Already on the desk</p>
        {ELSE.map((row) => (
          <Door key={row.to} {...row} />
        ))}
      </section>
    </main>
  );
}
