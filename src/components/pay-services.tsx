import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { PrivateRail } from "@/components/private-rail";
import { WalletSend } from "@/components/wallet-send";
import { AGENT, HOUSE, houseUsdc } from "@/lib/house-send";

const CHOICES = [
  { id: "simple", label: "Simple", line: "USDC on the chain. The wallet signs." },
  { id: "bearer", label: "Bearer", line: "The code is the money. Solana is only the way in and the way out." },
  { id: "notes", label: "Notes", line: "Blinded notes. Handing them over is not a transfer." },
] as const;

type Choice = (typeof CHOICES)[number]["id"];

export function PayServices({ rail }: { rail: string }) {
  const [which, setWhich] = useState<Choice>("simple");
  const [usd, setUsd] = useState("0.10");
  const [busy, setBusy] = useState(false);
  const [proof, setProof] = useState("");

  async function house() {
    const n = Number(usd);
    setBusy(true);
    setProof("");
    try {
      const sent = await houseUsdc({ data: { to: AGENT, usd: n } });
      setProof(`${sent.signature} · house ${sent.fromUsdc.toFixed(2)} · agent ${sent.toUsdc.toFixed(2)}`);
      toast.success("Devnet USDC moved. The Coffer key signed.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nothing was signed.";
      setProof(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Pay</p>
      <h2 className="mt-1 text-lg font-semibold">Three services. All of them stay.</h2>
      <p className="mt-1 text-xs text-white/40">One door for a wallet. POST /api/senda. Phantom signs. This page does not.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {CHOICES.map((row) => (
          <button key={row.id} type="button" onClick={() => setWhich(row.id)} className={`h-9 rounded-full px-3 text-sm ${which === row.id ? "bg-white text-black" : "bg-white/10"}`}>
            {row.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-white/55">{CHOICES.find((row) => row.id === which)?.line}</p>
      {which === "simple" ? (
        <div className="mt-4 space-y-4">
          <WalletSend />
          <div className="rounded-2xl border border-white/10 p-3">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Devnet · Coffer signs</p>
            <p className="mt-1 text-sm text-white/55">The house key stands in for Phantom. It can send $0.01 to $5 of devnet USDC to the agent wallet. Mainnet is not asked.</p>
            <p className="mt-2 break-all font-mono text-[11px] text-white/40">{HOUSE}</p>
            <div className="mt-2 flex gap-2">
              <input value={usd} onChange={(event) => setUsd(event.target.value)} inputMode="decimal" className="h-11 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
              <button type="button" disabled={busy} onClick={() => void house()} className="h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Signing" : "Send from the house"}</button>
            </div>
            {proof ? <p className="mt-2 break-all font-mono text-[11px] text-white/70">{proof}</p> : null}
          </div>
        </div>
      ) : null}
      {which === "bearer" ? <Link to="/private" className="mt-4 flex h-12 items-center justify-center rounded-full bg-[#d7e36a] text-sm font-semibold text-black">Open Bearer</Link> : null}
      {which === "notes" ? <div className="mt-4"><PrivateRail rail={rail} /></div> : null}
    </section>
  );
}
