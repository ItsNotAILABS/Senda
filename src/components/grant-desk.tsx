import { useEffect, useState } from "react";
import { toast } from "sonner";
import { grantMemo, revokeMemo } from "@/lib/grant";
import { fileGrant, grantCheck, grantList, revokeGrant } from "@/lib/grant-service";
import { chainRpc, connectPhantom, signAndBroadcast } from "@/lib/phantom";
import { explainPayment } from "@/lib/payment-error";

const SCOPES = ["move", "send", "trade", "usdc", "all"] as const;
const field = "min-h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-4 text-sm outline-none";

type Row = { scope: string; subject: string; capUsd: number; spentUsd: number; owner: string; signature: string; revoked: boolean };

export function GrantDesk() {
  const [scope, setScope] = useState<string>("move");
  const [custom, setCustom] = useState("");
  const [subject, setSubject] = useState("");
  const [cap, setCap] = useState(5);
  const [rows, setRows] = useState<Row[]>([]);
  const [checkScope, setCheckScope] = useState("send");
  const [checkUsd, setCheckUsd] = useState("1");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  function namedScope(): string {
    const next = (custom || scope).trim().toLowerCase();
    return /^[a-z][a-z0-9-]{0,24}$/.test(next) ? next : "";
  }

  async function load(who = subject) {
    const listed = await grantList({ data: { subject: who.trim() } });
    setRows(listed.rows);
  }

  useEffect(() => {
    void load("").catch(() => setRows([]));
  }, []);

  async function sign(memo: string, note: string): Promise<string> {
    const owner = await connectPhantom();
    const { PublicKey, Transaction, TransactionInstruction } = await import("@solana/web3.js");
    const block = (await chainRpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } };
    if (!block.value?.blockhash) throw new Error("No blockhash. Nothing was signed.");
    const tx = new Transaction();
    tx.feePayer = new PublicKey(owner);
    tx.recentBlockhash = block.value.blockhash;
    tx.add(new TransactionInstruction({
      programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
      keys: [{ pubkey: new PublicKey(owner), isSigner: true, isWritable: false }],
      data: new TextEncoder().encode(memo),
    }));
    return signAndBroadcast(tx, note);
  }

  async function issue() {
    const who = subject.trim();
    const use = namedScope();
    if (!who || !use) return toast.error("Name the subject and the scope. Nothing was signed.");
    setBusy(true);
    try {
      const signature = await sign(grantMemo(who, cap, use), "Grant");
      const filed = await fileGrant({ data: { signature, subject: who } });
      toast.success(`${filed.scope} granted for ${filed.subject}. $${filed.capUsd.toFixed(2)}.`);
      await load(who);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(signature: string) {
    setBusy(true);
    try {
      const signed = await sign(revokeMemo(signature), "Revoke");
      await revokeGrant({ data: { signature: signed } });
      toast.success("Revoked.");
      await load(subject.trim());
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function ask() {
    const who = subject.trim();
    if (!who) return toast.error("Name the subject.");
    setBusy(true);
    try {
      const row = await grantCheck({ data: { subject: who, scope: checkScope, usd: Number(checkUsd) } });
      setAnswer(row.ok ? `Allowed. $${row.leftUsd.toFixed(2)} would be left.` : row.why);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-6 text-white">
      <p className="text-[11px] tracking-[0.16em] text-[#c6a36a] uppercase">Grant</p>
      <h1 className="mt-1 font-display text-[1.7rem] leading-tight tracking-tight">Let a system ask before it moves money.</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/55">You sign once. After the chain confirms it, that system has to ask. Move covers send, trade, and USDC. The dollar cap still applies.</p>
      <label className="mt-5 block text-[12px] text-white/45">Who can ask</label>
      <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="A wallet, a worker, a product" className={`${field} mt-1`} />
      <div className="mt-3 flex flex-wrap gap-2">
        {SCOPES.map((item) => (
          <button key={item} type="button" onClick={() => { setScope(item); setCustom(""); }} className={`h-8 rounded-full px-3 text-[13px] font-medium ${!custom && scope === item ? "bg-white text-black" : "bg-white/10 text-white/75"}`}>{item}</button>
        ))}
      </div>
      <input value={custom} onChange={(event) => setCustom(event.target.value)} placeholder="Or a name this system uses" className={`${field} mt-3`} />
      <p className="mt-4 text-[12px] text-white/45">Cap</p>
      <div className="mt-2 flex gap-2">
        {[1, 5, 25].map((n) => (
          <button key={n} type="button" onClick={() => setCap(n)} className={`h-8 rounded-full px-3 font-mono text-sm ${cap === n ? "bg-white text-black" : "bg-white/10"}`}>${n}</button>
        ))}
      </div>
      <button type="button" disabled={busy} onClick={() => void issue()} className="mt-4 h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-black disabled:opacity-40">{busy ? "Waiting on the wallet" : "Sign the grant"}</button>
      <div className="mt-6 rounded-[22px] border border-white/10 bg-[#101210] p-4">
        <p className="text-sm font-medium">Check before anything moves</p>
        <p className="mt-1 text-[12px] text-white/45">Ask whether this subject can still spend that amount.</p>
        <div className="mt-3 flex gap-2">
          <input value={checkScope} onChange={(event) => setCheckScope(event.target.value)} aria-label="Scope" className={field} />
          <input value={checkUsd} onChange={(event) => setCheckUsd(event.target.value)} aria-label="Dollars" className={`${field} w-24`} />
        </div>
        <button type="button" disabled={busy} onClick={() => void ask()} className="mt-3 h-10 rounded-full bg-white/10 px-4 text-sm font-semibold disabled:opacity-40">Check</button>
        {answer ? <p className="mt-3 text-sm">{answer}</p> : null}
      </div>
      <ul className="mt-6 space-y-3">
        {rows.map((row) => (
          <li key={row.signature} className="rounded-2xl border border-white/10 p-4">
            <p className="font-mono text-sm">{row.revoked ? "Revoked" : row.scope} · {row.subject}</p>
            <p className="mt-1 text-sm text-white/55">${row.spentUsd.toFixed(2)} of ${row.capUsd.toFixed(2)} used. {row.owner.slice(0, 4)}… signed.</p>
            {row.revoked ? null : <button type="button" disabled={busy} onClick={() => void revoke(row.signature)} className="mt-3 h-10 rounded-full border border-white/15 px-3 text-sm disabled:opacity-40">Revoke</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
