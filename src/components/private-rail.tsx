import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PayQr } from "@/components/pay-qr";
import { ecashInfo, ecashIssue, ecashReissue } from "@/lib/ecash-desk";
import { DENOMS, blind, changeDenoms, packNote, packPurse, splitUsd, unblind, unpackNote, unpackPurse, verify, type Denom } from "@/lib/ecash";

type Info = Awaited<ReturnType<typeof ecashInfo>>;

/** The rail name stays on this screen. Issue is a blinded number and a denomination. A swap is the old note plus new blinds. */
export function PrivateRail({ rail }: { rail: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [denom, setDenom] = useState<Denom>(5);
  const [amount, setAmount] = useState(25);
  const [note, setNote] = useState("");
  const [keep, setKeep] = useState("");
  const [taken, setTaken] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void ecashInfo().then(setInfo).catch(() => setInfo(null));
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
      if (!verify(serial, sig, key)) throw new Error("The mint's signature did not open.");
      setNote(packNote(serial, denom, signed.epoch, sig, key));
      toast.success(`$${denom} note. ${rail} was not sent to the mint.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was issued.");
    } finally {
      setBusy(false);
    }
  }

  async function makeNotes() {
    if (!info) {
      toast.error("The mint is not ready.");
      return;
    }
    if (!Number.isInteger(amount) || amount < 1) {
      toast.error("Enter whole dollars.");
      return;
    }
    if (info.backingUsd < amount) return;
    setBusy(true);
    try {
      const notes: string[] = [];
      for (const piece of splitUsd(amount)) {
        const key = info.keys.find((row) => row.denom === piece);
        if (!key) throw new Error("The mint is not ready.");
        const serial = crypto.getRandomValues(new Uint8Array(32));
        const hidden = blind(serial, key);
        const signed = await ecashIssue({ data: { blinded: hidden.blinded.toString(), denom: piece } });
        const sig = unblind(BigInt(signed.signed), hidden.r, key);
        if (!verify(serial, sig, key)) throw new Error("The mint's signature did not open.");
        notes.push(packNote(serial, piece, signed.epoch, sig, key));
      }
      setNote(packPurse(notes));
      toast.success(`$${amount} in notes. ${rail} was not sent to the mint.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was issued.");
    } finally {
      setBusy(false);
    }
  }

  async function take() {
    if (!info) {
      toast.error("The mint is not ready.");
      return;
    }
    const oldNotes = unpackPurse(taken.trim());
    if (!oldNotes) {
      toast.error("Those are not notes.");
      return;
    }
    setBusy(true);
    try {
      const fresh: string[] = [];
      for (const old of oldNotes) {
        const opened = unpackNote(old);
        if (!opened) throw new Error("That is not a note.");
        const pieces = splitUsd(opened.denom);
        const prepared = pieces.map((piece) => {
          const key = info.keys.find((row) => row.denom === piece);
          if (!key) throw new Error("The mint is not ready.");
          const serial = crypto.getRandomValues(new Uint8Array(32));
          const hidden = blind(serial, key);
          return { serial, r: hidden.r, denom: piece, blinded: hidden.blinded.toString(), key };
        });
        const swapped = await ecashReissue({
          data: { note: old, blinds: prepared.map((row) => ({ blinded: row.blinded, denom: row.denom })) },
        });
        if (swapped.signed.length !== prepared.length) throw new Error("The mint did not sign every note.");
        for (let index = 0; index < prepared.length; index += 1) {
          const row = prepared[index];
          const raw = swapped.signed[index];
          if (!row || !raw) throw new Error("The mint did not sign every note.");
          const sig = unblind(BigInt(raw), row.r, row.key);
          if (!verify(row.serial, sig, row.key)) throw new Error("The mint's signature did not open.");
          fresh.push(packNote(row.serial, row.denom, swapped.epoch, sig, row.key));
        }
      }
      setNote(packPurse(fresh));
      setTaken("");
      toast.success("Fresh notes. The ones you took are dead. The mint never saw the new serials.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was swapped.");
    } finally {
      setBusy(false);
    }
  }

  async function handPart() {
    if (!info) {
      toast.error("The mint is not ready.");
      return;
    }
    const oldNotes = unpackPurse(taken.trim());
    const opened = oldNotes?.length === 1 ? unpackNote(oldNotes[0]!) : null;
    if (!opened || !oldNotes) {
      toast.error("Paste one note to break.");
      return;
    }
    let pay: Denom[];
    let change: Denom[];
    try {
      pay = splitUsd(amount);
      change = changeDenoms(opened.denom, amount);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That note does not cover it.");
      return;
    }
    const plan = [...pay.map((denom) => ({ denom, hand: true })), ...change.map((denom) => ({ denom, hand: false }))];
    setBusy(true);
    try {
      const prepared = plan.map((row) => {
        const key = info.keys.find((item) => item.denom === row.denom);
        if (!key) throw new Error("The mint is not ready.");
        const serial = crypto.getRandomValues(new Uint8Array(32));
        const hidden = blind(serial, key);
        return { ...row, serial, r: hidden.r, blinded: hidden.blinded.toString(), key };
      });
      const swapped = await ecashReissue({
        data: { note: oldNotes[0]!, blinds: prepared.map((row) => ({ blinded: row.blinded, denom: row.denom })) },
      });
      const handed: string[] = [];
      const kept: string[] = [];
      prepared.forEach((row, index) => {
        const sig = unblind(BigInt(swapped.signed[index]!), row.r, row.key);
        if (!verify(row.serial, sig, row.key)) throw new Error("The mint's signature did not open.");
        const packed = packNote(row.serial, row.denom, swapped.epoch, sig, row.key);
        (row.hand ? handed : kept).push(packed);
      });
      setNote(packPurse(handed));
      setKeep(kept.length ? packPurse(kept) : "");
      setTaken("");
      toast.success("The note was broken. Hand one purse. Keep the other. The mint did not see either serial.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was broken.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-[#d7e36a]/30 bg-black/30 p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Private · {rail}</p>
      <h2 className="mt-1 text-lg font-semibold">Send notes. No chain transfer. No name stored.</h2>
      <div className="mt-3">
          <p className="text-sm text-white/55">
            {info ? `${info.wallets} pool wallet${info.wallets === 1 ? "" : "s"}, ${info.network}, $${info.backingUsd.toFixed(2)} backed.` : "Reading the pool…"}
            {" "}The mint never receives the word {rail}.
          </p>
          <label className="mt-3 block text-xs text-white/45">Amount</label>
          <input
            inputMode="numeric"
            value={amount || ""}
            onChange={(event) => {
              const raw = event.target.value.replace(/[^\d]/g, "");
              setAmount(raw ? Number(raw) : 0);
            }}
            className="mt-1 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none"
          />
          <button type="button" disabled={busy || !info || !Number.isInteger(amount) || amount < 1 || info.backingUsd < amount} onClick={() => void makeNotes()} className="mt-3 h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">
            {info && Number.isInteger(amount) && amount >= 1 && info.backingUsd < amount ? "The pool cannot back it" : "Make the notes"}
          </button>
          <div className="mt-3 flex flex-wrap gap-2">
            {DENOMS.map((n) => (
              <button key={n} type="button" onClick={() => setDenom(n)} className={`h-9 rounded-full px-3 text-sm ${denom === n ? "bg-white text-black" : "bg-white/10"}`}>${n}</button>
            ))}
          </div>
          <button type="button" disabled={busy || !info || info.backingUsd < denom} onClick={() => void issue()} className="mt-3 h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">
            {info && info.backingUsd < denom ? "Pool cannot back this" : `Issue $${denom}`}
          </button>
          {note ? (
            <div className="mt-4">
              <PayQr value={note} />
              <p className="mt-2 break-all font-mono text-[11px] text-white/70">{note}</p>
              <button type="button" onClick={() => void navigator.clipboard.writeText(note)} className="mt-2 h-10 rounded-full border border-white/15 px-3 text-sm">Copy</button>
            </div>
          ) : null}
          <textarea value={taken} onChange={(event) => setTaken(event.target.value)} placeholder="Take these notes" rows={2} className="mt-4 w-full rounded-2xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-[11px] outline-none" />
          <button type="button" disabled={busy || taken.trim().length < 20} onClick={() => void take()} className="mt-2 h-10 rounded-full border border-white/15 px-3 text-sm">Take these notes</button>
          <button type="button" disabled={busy || taken.trim().length < 20 || amount < 1} onClick={() => void handPart()} className="mt-2 ml-2 h-10 rounded-full border border-white/15 px-3 text-sm">Break off ${amount || 0}</button>
          {keep ? <p className="mt-3 break-all font-mono text-[11px] text-white/70">Keep {keep}</p> : null}
        </div>
    </section>
  );
}
