import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PrivateRail } from "@/components/private-rail";
import { ecashInfo, ecashIssue, ecashRedeem } from "@/lib/ecash-desk";
import { DENOMS, blind, packNote, unblind, verify, type Denom } from "@/lib/ecash";

type Info = Awaited<ReturnType<typeof ecashInfo>>;

export function PrivateNote() {
  const [info, setInfo] = useState<Info | null>(null);
  const [denom, setDenom] = useState<Denom>(5);
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<{ serial: string; blinded: string } | null>(null);
  const [taken, setTaken] = useState("");
  const [busy, setBusy] = useState(false);

  function refresh() {
    void ecashInfo()
      .then(setInfo)
      .catch(() => setInfo(null));
  }

  useEffect(() => {
    refresh();
  }, []);

  async function issue() {
    const key = info?.keys.find((row) => row.denom === denom);
    if (!info || !key) {
      toast.error("The mint is not ready.");
      return;
    }
    setBusy(true);
    try {
      const serial = crypto.getRandomValues(new Uint8Array(32));
      const hidden = blind(serial, key);
      const signed = await ecashIssue({ data: { blinded: hidden.blinded.toString(), denom } });
      const sig = unblind(BigInt(signed.signed), hidden.r, key);
      if (!verify(serial, sig, key) || signed.epoch !== info.epoch) throw new Error("The mint's signature did not open.");
      const serialHex = [...serial].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      setProof({ serial: serialHex.slice(0, 16), blinded: hidden.blinded.toString().slice(0, 16) });
      setNote(packNote(serial, denom, signed.epoch, sig, key));
      toast.success("Issued. The mint signed the hidden serial. It did not see it.");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was issued.");
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    setBusy(true);
    try {
      const spent = await ecashRedeem({ data: { note: taken.trim() } });
      setTaken("");
      toast.success(`$${spent.denom} accepted. Only a hash of the serial was kept.`);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was spent.");
    } finally {
      setBusy(false);
    }
  }

  const ends = info ? new Date(info.expiresAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";

  return (
    <section className="rounded-[28px] border border-white/10 p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Tier B · off the chain · Tier C pool</p>
      <h2 className="mt-1 font-display text-2xl tracking-tight">A note even we cannot link</h2>
      <p className="mt-2 text-sm leading-relaxed text-white/55">You hide the serial. The mint signs that hidden number and never learns it. When the note is spent, we keep a hash of the serial, the denomination, and the totals. We do not keep who was issued it, who spent it, or a wallet. A test refuses the book if a record names a party.</p>
      <p className="mt-2 text-sm leading-relaxed text-white/55">The pool is funded ahead of time. Issuing draws against that balance, not against Phantom, and this screen does not show the wallet. Funding the pool is still a real transfer. Everything after that is the note.</p>
      <p className="mt-3 font-mono text-sm text-white/70">
        {info ? `Checked ${info.wallets} Coffer wallet${info.wallets === 1 ? "" : "s"} on ${info.network}. Pool $${info.backingUsd.toFixed(2)}. Outstanding $${info.outstandingUsd.toFixed(2)}.` : "Reading the pool…"}
      </p>
      {info && info.backingUsd < denom ? <p className="mt-1 text-sm text-white/55">A ${denom} note is refused. The pool does not cover it. That refusal is the backing check, not a hidden error.</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {DENOMS.map((n) => (
          <button key={n} type="button" onClick={() => setDenom(n)} className={`h-9 rounded-full px-3 text-sm ${denom === n ? "bg-white text-black" : "bg-white/10"}`}>${n}</button>
        ))}
      </div>
      <button type="button" disabled={busy || !info || info.backingUsd < denom} onClick={() => void issue()} className="mt-3 h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Working" : info && info.backingUsd < denom ? "Pool cannot back this" : `Issue $${denom}`}</button>
      {proof ? (
        <div className="mt-4 rounded-2xl border border-white/10 p-3 font-mono text-[11px] leading-relaxed text-white/70">
          <p>You kept {proof.serial}…</p>
          <p>The mint was sent {proof.blinded}…</p>
          <p>Those are not the same number. The book does not get either one.</p>
        </div>
      ) : null}
      {note ? (
        <div className="mt-4">
          <p className="text-sm text-white/55">This is the note. It is not a wallet. Copy it before you leave. This page will not remember it.</p>
          <p className="mt-2 break-all font-mono text-[11px] text-white/70">{note}</p>
          <button type="button" onClick={() => void navigator.clipboard.writeText(note)} className="mt-2 h-10 rounded-full border border-white/15 px-3 text-sm">Copy the note</button>
        </div>
      ) : null}
      <div className="mt-6">
        <p className="text-sm leading-relaxed text-white/55">Pay an amount with several notes. Hand the code. Whoever takes them swaps them for fresh notes.</p>
        <div className="mt-3">
          <PrivateRail rail="Note" />
        </div>
      </div>
      <label className="mt-6 block text-xs text-white/45">Accept a note</label>
      <textarea value={taken} onChange={(event) => setTaken(event.target.value)} placeholder="sp1…" rows={3} className="mt-1 w-full rounded-2xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-[11px] outline-none" />
      <button type="button" disabled={busy || taken.trim().length < 20} onClick={() => void redeem()} className="mt-2 h-11 rounded-full border border-white/15 px-4 text-sm">Accept it</button>
      <div className="mt-6">
        <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">The book on disk</p>
        {info && info.spent.length ? (
          <ul className="mt-2 space-y-1 font-mono text-[11px] text-white/55">
            {info.spent.map((hash) => <li key={hash}>{hash}</li>)}
          </ul>
        ) : <p className="mt-2 text-sm text-white/45">No spent hash yet. Issued {info ? Object.values(info.issued).reduce((s, n) => s + n, 0) : 0}. Redeemed {info ? Object.values(info.redeemed).reduce((s, n) => s + n, 0) : 0}.</p>}
        {ends ? <p className="mt-2 text-xs text-white/35">Notes from this mint die {ends}.</p> : null}
      </div>
    </section>
  );
}
