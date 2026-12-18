import { useState } from "react";
import { toast } from "sonner";
import { issueStripeCard } from "@/lib/stripe-issue";

type Made = { id: string; last4: string; brand: string; exp: string; status: string };

export function IssueCard() {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postal, setPostal] = useState("");
  const [country, setCountry] = useState("US");
  const [daily, setDaily] = useState("500");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);

  async function issue() {
    setBusy(true);
    try {
      const row = await issueStripeCard({
        data: {
          first: first.trim(),
          last: last.trim(),
          email: email.trim(),
          line1: line1.trim(),
          city: city.trim(),
          state: state.trim(),
          postal: postal.trim(),
          country: country.trim().toUpperCase(),
          dailyUsd: Number(daily),
        },
      });
      if (!row.ok) throw new Error(row.error);
      setMade(row);
      toast.success(row.last4 ? `Card •••• ${row.last4}` : "Stripe issued the card.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Stripe did not issue a card.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Card</p>
      <h2 className="mt-1 text-lg font-semibold">Issue a virtual card</h2>
      <p className="mt-2 text-sm text-white/60">Stripe Issuing creates the cardholder, then the card, on this Stripe account. The daily cap is in dollars. The full number stays at Stripe. A store clears it only if Issuing is on. If it is not, Stripe says so and nothing is invented.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="First name" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <input value={last} onChange={(e) => setLast(e.target.value)} placeholder="Last name" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" inputMode="email" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none sm:col-span-2" />
        <input value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="Street" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none sm:col-span-2" />
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <input value={state} onChange={(e) => setState(e.target.value)} placeholder="State" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <input value={postal} onChange={(e) => setPostal(e.target.value)} placeholder="Postal code" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} placeholder="US" maxLength={2} className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
      </div>
      <div className="mt-2 flex gap-2">
        <input value={daily} onChange={(e) => setDaily(e.target.value)} inputMode="decimal" aria-label="Daily cap in dollars" className="h-12 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
        <button type="button" disabled={busy} onClick={() => void issue()} className="h-12 flex-1 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
          {busy ? "Asking Stripe" : "Issue card"}
        </button>
      </div>
      {made ? (
        <p className="mt-3 font-mono text-sm text-white/80">
          {made.brand || "Card"} •••• {made.last4 || "——"} {made.exp ? `· ${made.exp}` : ""} · {made.status}
          <span className="mt-1 block break-all text-[11px] text-white/45">{made.id}</span>
        </p>
      ) : null}
    </section>
  );
}
