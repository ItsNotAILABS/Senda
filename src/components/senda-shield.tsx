import { useState } from "react";
import { toast } from "sonner";
import { openCase, programName, type ShieldCase } from "@/lib/shield";

function when(time: number | null): string {
  if (!time) return "Time not on this read";
  return new Date(time * 1000).toLocaleString();
}

function short(value: string): string {
  if (value.length < 12) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

function coin(mint: string): string {
  if (mint === "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v") return "USDC";
  if (mint === "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB") return "USDT";
  if (mint === "So11111111111111111111111111111111111111112") return "SOL";
  return short(mint);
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
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SendaShield</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Open a case from the chain.</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">
          Paste a signature or a wallet. The desk decodes the instructions, the SOL, and the tokens, then opens every account and every next signature on this page. It does not leave for another explorer. It does not name a person. It does not recover funds.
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
          <article className="senda-card send-glass mt-4 overflow-hidden rounded-[28px] p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">{file.kind === "signature" ? "Transaction" : "Wallet"}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2 py-1 text-[11px] font-semibold ${file.failed ? "bg-[#3a1520] text-[#ff5d73]" : "bg-[#1c2a12] text-[#d7e36a]"}`}>{file.failed ? "Failed" : file.kind === "signature" ? "Landed" : "Address"}</span>
              {file.kind === "signature" && file.feeSol ? <span className="font-mono text-[11px] text-white/45">fee {file.feeSol.toFixed(6)} SOL</span> : null}
              <span className="text-[11px] text-white/40">{file.steps.length ? `${file.steps.length} instructions` : "No decoded instructions"}</span>
            </div>
            <h2 className="mt-2 break-all font-mono text-[13px] leading-relaxed">{file.id}</h2>
            <p className="mt-2 text-sm text-white/55">{when(file.when)}{file.slot ? ` · slot ${file.slot.toLocaleString("en-US")}` : ""}{file.kind === "address" ? ` · ${file.feeSol.toFixed(4)} SOL on it now` : ""}</p>
            <ul className="mt-4 grid gap-2">
              {file.flags.map((flag) => (
                <li key={flag.line} className={`rounded-2xl border px-3 py-3 text-sm leading-relaxed ${flag.tone === "watch" ? "border-[#d7e36a]/40 bg-[#d7e36a]/10" : "border-white/10"}`}>{flag.line}</li>
              ))}
            </ul>
            {file.steps.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Instructions</p>
                <ol className="mt-2 grid gap-2">
                  {file.steps.map((step, index) => (
                    <li key={`${step.program}${step.line}${index}`} className="flex items-baseline justify-between gap-3 rounded-2xl border border-white/10 px-3 py-2 text-sm">
                      <span className="text-white/70">{index + 1}. {step.line}</span>
                      <span className="shrink-0 font-mono text-[11px] text-[#d7e36a]">{step.program}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {file.moves.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">SOL</p>
                <ul className="mt-2 grid gap-2">
                  {file.moves.map((move) => (
                    <li key={`${move.address}${move.sol}`}>
                      <button type="button" onClick={() => void open(move.address)} className="flex w-full items-baseline justify-between gap-3 rounded-2xl border border-white/10 px-3 py-2 text-left text-sm">
                        <span className="font-mono text-xs text-white/70">{short(move.address)}{move.signer ? " · signer" : ""}</span>
                        <span className={move.sol < 0 ? "text-[#ff5d73]" : "text-[#d7e36a]"}>{move.sol > 0 ? "+" : ""}{move.sol.toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-white/40">Tap an account. It opens in Senda.</p>
              </div>
            ) : null}
            {file.flows.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">What the balances did</p>
                <ul className="mt-2 grid gap-2">
                  {file.flows.map((flow) => (
                    <li key={`${flow.owner}${flow.mint}${flow.delta}`} className="flex items-baseline justify-between gap-3 rounded-2xl border border-white/10 px-3 py-2 text-sm">
                      <button type="button" onClick={() => void open(flow.owner)} className="min-w-0 break-all text-left font-mono text-xs text-white/55">{short(flow.owner)} · {coin(flow.mint)}</button>
                      <span className={flow.delta < 0 ? "text-[#ff5d73]" : "text-[#d7e36a]"}>{flow.delta > 0 ? "+" : ""}{flow.delta.toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {file.programs.length ? (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {file.programs.map((id) => (
                  <button key={id} type="button" onClick={() => void open(id)} className="max-w-full break-all rounded-full border border-white/10 px-2 py-1 text-left font-mono text-[11px] text-[#d7e36a]">{programName(id) || short(id)}</button>
                ))}
              </div>
            ) : null}
            {file.hops.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">{file.kind === "signature" ? "Next signatures on the account that moved the most" : "Recent signatures"}</p>
                <ul className="mt-2 grid gap-2">
                  {file.hops.map((hop) => (
                    <li key={hop.signature}>
                      <button type="button" onClick={() => void open(hop.signature)} className="w-full break-all rounded-2xl border border-white/10 px-3 py-2 text-left font-mono text-[11px] leading-relaxed text-white/70">
                        <span className="block text-[10px] uppercase tracking-[0.12em] text-white/35">{hop.err ? "Failed" : "Landed"}{hop.time ? ` · ${when(hop.time)}` : ""}</span>
                        {hop.signature}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-white/40">Tap one. That signature opens here, as its own case.</p>
              </div>
            ) : null}
            {file.logs.length ? (
              <div className="mt-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Log</p>
                <ul className="mt-2 grid gap-1">
                  {file.logs.map((row) => (
                    <li key={row} className="break-all font-mono text-[11px] leading-relaxed text-white/45">{row}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="mt-4 text-sm text-white/55">{file.line}</p>
          </article>
        ) : null}
      </div>
    </main>
  );
}
