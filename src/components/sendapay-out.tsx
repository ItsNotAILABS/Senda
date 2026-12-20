import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { CashPickup } from "@/components/cash-pickup";
import { CounterCash } from "@/components/counter-cash";
import { DflowEquities } from "@/components/dflow-equities";
import { IssueCard } from "@/components/issue-card";
import { connectPhantom } from "@/lib/phantom";
import { payToken } from "@/lib/solana-pay";
import { stripeUsdc, stripeWallet } from "@/lib/stripe-payout";
import { useWalletCtx } from "@/lib/wallet-context";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const DOORS: { to: "/" | "/payments" | "/payments/add" | "/payments/exchange" | "/wallet" | "/safe" | "/invest" | "/revolut"; label: string; line: string }[] = [
  { to: "/payments/add", label: "Add", line: "Card, Apple Pay, bank" },
  { to: "/payments", label: "Send", line: "A person, USDC" },
  { to: "/payments/exchange", label: "Exchange", line: "Dollars, pesos, euros" },
  { to: "/wallet", label: "Crypto", line: "Buy or sell on the wallet" },
  { to: "/safe", label: "Vault", line: "A pocket you name" },
  { to: "/invest", label: "Markets", line: "The book you already trade" },
  { to: "/revolut", label: "Revolut", line: "Their app, your Revtag" },
];

export function SendapayOut() {
  const wallet = useWalletCtx();
  const linked = wallet.w.links.find((row) => row.kind === "phantom" || row.kind === "solana")?.address ?? "";
  const [lane, setLane] = useState<"cash" | "fiat" | "card">("cash");
  const [samsung, setSamsung] = useState("");
  const [samsungUsd, setSamsungUsd] = useState("20");
  const [stripeTo, setStripeTo] = useState("");
  const [stripeUsd, setStripeUsd] = useState("20");
  const [method, setMethod] = useState("");
  const [busy, setBusy] = useState("");

  async function paySamsung() {
    setBusy("samsung");
    try {
      const owner = linked || (await connectPhantom());
      if (!linked) {
        const kept = wallet.linkChain(owner, "Phantom", "phantom");
        if (!kept.ok) throw new Error(kept.error || "Could not keep the address.");
      }
      const done = await payToken({ owner, to: samsung.trim(), mint: USDC, symbol: "USDC", amount: Number(samsungUsd), decimals: 6 });
      toast.success(`USDC sent. ${done.signature.slice(0, 8)}… Samsung has no separate payout.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Not signed.");
    } finally {
      setBusy("");
    }
  }

  async function saveWallet() {
    setBusy("stripe");
    try {
      const row = await stripeWallet({ data: { address: stripeTo.trim() } });
      if (!row.ok) throw new Error(row.error);
      setMethod(row.id);
      toast.success(row.id ? "Stripe saved the wallet." : "Stripe answered.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Stripe did not save it.");
    } finally {
      setBusy("");
    }
  }

  async function sendStripe() {
    setBusy("stripe");
    try {
      if (!method) throw new Error("Save the wallet first.");
      const row = await stripeUsdc({ data: { payoutMethod: method, usd: Number(stripeUsd) } });
      if (!row.ok) throw new Error(row.error);
      toast.success(`${row.status || "Sent"} ${row.id}`.trim());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Stripe did not send.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Account</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">Cash, fiat, and a card.</h2>
        <p className="mt-1 text-sm text-white/55">Same account. Cash is picked up. Fiat leaves as USDC through Stripe. The card is issued on Stripe, not drawn here.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {(["cash", "fiat", "card"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setLane(id)} className={`min-h-11 rounded-full text-sm font-semibold capitalize ${lane === id ? "bg-white text-black" : "bg-white/10"}`}>
              {id}
            </button>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {DOORS.map((door) => (
          <Link key={door.label} to={door.to} className="rounded-2xl border border-white/10 bg-[#10131c] px-3 py-3">
            <span className="block text-sm font-semibold">{door.label}</span>
            <span className="mt-1 block text-[11px] text-white/45">{door.line}</span>
          </Link>
        ))}
      </div>
      {lane === "cash" ? (
        <>
          <CounterCash />
          <CashPickup />
        </>
      ) : null}
      {lane === "fiat" ? (
        <>
          <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
            <h2 className="text-lg font-semibold">Stripe USDC</h2>
            <p className="mt-2 text-sm text-white/60">Stripe saves the Solana address, then sends USDC from the financial account. Without the secret, nothing is saved. Without STRIPE_FINANCIAL_ACCOUNT, nothing is sent.</p>
            <input value={stripeTo} onChange={(event) => setStripeTo(event.target.value.trim())} placeholder="Their Solana address" spellCheck={false} className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <div className="mt-2 flex gap-2">
              <input value={stripeUsd} onChange={(event) => setStripeUsd(event.target.value)} inputMode="decimal" className="h-12 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
              <button type="button" disabled={busy !== ""} onClick={() => void saveWallet()} className="h-12 rounded-full border border-white/15 px-4 text-sm">Save wallet</button>
              <button type="button" disabled={busy !== "" || !method} onClick={() => void sendStripe()} className="h-12 flex-1 rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">Send</button>
            </div>
            {method ? <p className="mt-2 break-all font-mono text-[11px] text-white/50">{method}</p> : null}
          </section>
          <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
            <h2 className="text-lg font-semibold">Samsung Stablecoin Account</h2>
            <p className="mt-2 text-sm text-white/60">Samsung does not publish a payout API. This is a USDC send to the address in Samsung Wallet. It is not a bank remittance.</p>
            <input value={samsung} onChange={(event) => setSamsung(event.target.value.trim())} placeholder="Address from Samsung Wallet" spellCheck={false} className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <div className="mt-2 flex gap-2">
              <input value={samsungUsd} onChange={(event) => setSamsungUsd(event.target.value)} inputMode="decimal" className="h-12 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
              <button type="button" disabled={busy !== ""} onClick={() => void paySamsung()} className="h-12 flex-1 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">{busy === "samsung" ? "Waiting on Phantom" : "Send USDC"}</button>
            </div>
          </section>
        </>
      ) : null}
      {lane === "card" ? <IssueCard /> : null}
      <DflowEquities />
    </div>
  );
}
