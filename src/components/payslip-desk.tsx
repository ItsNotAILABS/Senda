import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { toast } from "sonner";
import nacl from "tweetnacl";
import { payUsdc } from "@/lib/solana-pay";
import { closeSlip, openSlip, slipState } from "@/lib/payslip.server";
import { USDC_MINT, buildUnsigned, readSlip, sealSlip, slipText } from "@/lib/payslip";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

const field = "min-h-14 w-full rounded-2xl border border-white/10 bg-black/40 px-4 font-mono text-lg outline-none";

function b58ToBytes(text: string): Uint8Array {
  return new PublicKey(text).toBytes();
}

export function PayslipDesk() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [usd, setUsd] = useState("20");
  const [days, setDays] = useState("90");
  const [slip, setSlip] = useState("");
  const [paste, setPaste] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState("");

  async function make() {
    if (!owner) return toast.error("Connect Phantom. That wallet is the issuer.");
    const whole = Math.round(Number(usd) * 1_000_000);
    const life = Math.round(Number(days));
    if (!(whole > 0)) return toast.error("Set a USDC amount.");
    if (!(life > 0) || life > 90) return toast.error("90 days at most.");
    setBusy("make");
    try {
      const claim = nacl.randomBytes(16);
      const issued = Math.floor(Date.now() / 1000);
      const unsigned = buildUnsigned({
        mint: b58ToBytes(USDC_MINT),
        amount: BigInt(whole),
        claim,
        issuer: b58ToBytes(owner),
        issued,
        exp: issued + life * 24 * 60 * 60,
      });
      const injected = (window as unknown as {
        phantom?: { solana?: { signMessage?: (m: Uint8Array, d?: string) => Promise<{ signature: Uint8Array } | Uint8Array> } };
        solana?: { signMessage?: (m: Uint8Array, d?: string) => Promise<{ signature: Uint8Array } | Uint8Array> };
      }).phantom?.solana ?? (window as unknown as { solana?: { signMessage?: (m: Uint8Array, d?: string) => Promise<{ signature: Uint8Array } | Uint8Array> } }).solana;
      if (!injected?.signMessage) throw new Error("This wallet cannot sign a message.");
      const signed = await injected.signMessage(unsigned, "utf8");
      const signature = signed instanceof Uint8Array ? signed : signed.signature;
      const text = slipText(sealSlip(unsigned, signature));
      readSlip(text);
      const opened = await openSlip({ data: { slip: text } });
      if (!opened.ok) throw new Error(opened.error);
      setSlip(text);
      toast.success("Slip ready. Hand the code. Nothing moved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was issued.");
    } finally {
      setBusy("");
    }
  }

  async function pay() {
    setBusy("pay");
    try {
      const row = readSlip(paste);
      if (owner !== row.issuer) throw new Error("Only the issuer wallet can pay this.");
      const state = await slipState({ data: { hash: row.hash } });
      if (state.state !== "good") throw new Error(state.state === "redeemed" ? "Already paid." : "This slip is not payable.");
      const paid = await payUsdc({ owner, to, usd: Number(row.amount) / 1_000_000, memo: `slip ${row.hash.slice(0, 16)}`, deskFee: false });
      const closed = await closeSlip({ data: { hash: row.hash, signature: paid.signature, to } });
      if (!closed.ok) throw new Error(closed.error);
      toast.success("Paid. The slip is finished.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was paid.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3 px-3 py-3">
      <section className="rounded-[28px] border border-white/10 bg-[#10131c] p-5">
        <p className="font-mono text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Slip</p>
        <h1 className="mt-1 text-4xl font-semibold tracking-tight">Payslip</h1>
        <p className="mt-2 text-sm text-white/50">You sign it. Hand the code. Paying it is a USDC send. 90 days.</p>
        <input value={usd} onChange={(e) => setUsd(e.target.value)} inputMode="decimal" aria-label="USDC" className={`mt-4 ${field}`} />
        <input value={days} onChange={(e) => setDays(e.target.value)} inputMode="numeric" aria-label="Days" className={`mt-2 ${field}`} />
        <button type="button" disabled={busy === "make"} onClick={() => void make()} className="mt-3 min-h-14 w-full rounded-full bg-white text-base font-semibold text-black disabled:opacity-40">
          {busy === "make" ? "Waiting…" : "Make"}
        </button>
        {slip ? (
          <button type="button" onClick={() => void navigator.clipboard.writeText(slip).then(() => toast.success("Copied."))} className="mt-3 block w-full break-all rounded-2xl bg-black/40 p-3 text-left font-mono text-[11px] text-white/70">
            {slip}
          </button>
        ) : null}
      </section>
      <section className="rounded-[28px] border border-white/10 bg-[#10131c] p-5">
        <h2 className="text-2xl font-semibold">Pay one</h2>
        <textarea value={paste} onChange={(e) => setPaste(e.target.value)} aria-label="Slip" placeholder="Paste the slip" className="mt-3 min-h-24 w-full rounded-2xl border border-white/10 bg-black/40 p-3 font-mono text-[11px] outline-none" />
        <input value={to} onChange={(e) => setTo(e.target.value)} aria-label="Pay to" placeholder="Solana address" className={`mt-2 ${field} text-sm`} />
        <button type="button" disabled={busy === "pay"} onClick={() => void pay()} className="mt-3 min-h-14 w-full rounded-full bg-[#d6ff4a] text-base font-semibold text-black disabled:opacity-40">
          {busy === "pay" ? "Waiting…" : "Pay"}
        </button>
      </section>
    </div>
  );
}
