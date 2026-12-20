import { useState } from "react";
import { toast } from "sonner";
import { openCase, type ShieldCase } from "@/lib/shield";

function when(time: number | null): string {
  if (!time) return "Time not on this read";
  return new Date(time * 1000).toLocaleString();
}

function short(value: string): string {
  if (value.length < 12) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

/** Beta. A case is a chain read. It is not a recovery and it is not a name. */
export function SendaShield() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<ShieldCase | null>(null);

  async function open(raw = text) {
    setBusy(true);
    try {
      setText(raw);
      setFile(await openCase(raw));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The case did not open.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-6 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SendaShield · Beta</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Open a case from the chain.</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">
          Paste a signature or a wallet. The desk reads what moved, which programs were in the transaction, and whether the shape matches a lending burst. It does not name a person. It does not recover funds. A retained investigator still does that work. This is the read they should not have to beg one account for.
        </p>
        <form
          className="send-glass mt-5 rounded-[28px] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void open();
          }}
        >
          <label className="text-xs text-white/50">Signature or address</label>
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={3} spellCheck={false} placeholder="Paste it" className="mt-2 w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-3 py-3 font-mono text-xs outline-none" />
          <button type="submit" disabled={busy} className="mt-3 h-12 rounded-full bg-[#d7e36a] px-5 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Reading the chain" : "Open the case"}</button>
        </form>
        {file ? (
          <article className="senda-card send-glass mt-4 rounded-[28px] p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">{file.kind === "signature" ? "Transaction" : "Wallet"}</p>
            <h2 className="mt-1 break-all font-mono text-sm">{file.id}</h2>
            <p className="mt-2 text-sm text-white/55">{when(file.when)}{file.slot ? ` · slot ${file.slot}` : ""}{file.kind === "address" ? ` · ${file.feeSol.toFixed(4)} SOL on it now` : file.feeSol ? ` · fee ${file.feeSol.toFixed(6)} SOL` : ""}</p>
            <ul className="mt-4 grid gap-2">
              {file.flags.map((flag) => (
                <li key={flag.line} className={`rounded-2xl border px-3 py-3 text-sm leading-relaxed ${flag.tone === "watch" ? "border-[#d7e36a]/40 bg-[#d7e36a]/10" : "border-white/10"}`}>{flag.line}</li>
              ))}
            </ul>
            {file.flows.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">What the balances did</p>
                <ul className="mt-2 grid gap-2">
                  {file.flows.map((flow) => (
                    <li key={`${flow.owner}${flow.mint}${flow.delta}`} className="flex items-baseline justify-between gap-3 rounded-2xl border border-white/10 px-3 py-2 text-sm">
                      <span className="font-mono text-xs text-white/55">{short(flow.owner)} · {short(flow.mint)}</span>
                      <span className={flow.delta < 0 ? "text-[#ff5d73]" : "text-[#d7e36a]"}>{flow.delta > 0 ? "+" : ""}{flow.delta.toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {file.programs.length ? <p className="mt-4 break-all font-mono text-[11px] leading-relaxed text-white/40">Programs · {file.programs.map(short).join(" · ")}</p> : null}
            {file.hops.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">{file.kind === "signature" ? "Next signatures on the account that moved the most" : "Recent signatures"}</p>
                <ul className="mt-2 grid gap-2">
                  {file.hops.map((hop) => (
                    <li key={hop.signature}>
                      <button type="button" onClick={() => void open(hop.signature)} className="w-full rounded-2xl border border-white/10 px-3 py-2 text-left font-mono text-[11px] text-white/70">
                        {hop.err ? "Failed · " : ""}{hop.signature}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-white/40">Tap one. That signature opens as its own case.</p>
              </div>
            ) : null}
            <p className="mt-4 text-sm text-white/55">{file.line}</p>
          </article>
        ) : null}
      </div>
    </main>
  );
}
