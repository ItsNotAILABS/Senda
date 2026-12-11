import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { BearMake } from "@/components/bear-make";
import { PayScan } from "@/components/pay-scan";
import { PrivateNote } from "@/components/private-note";
import { SeriesLaunch } from "@/components/series-launch";
import { bearerLink, openBearer } from "@/lib/bear-link";

const PATH = [
  ["1", "Make", "Issue the instrument. A bearer is a code. A note is a blinded serial."],
  ["2", "Hand", "Show the QR, or copy the note. That handoff is the payment. Solana is not told."],
  ["3", "Receive", "The other person pastes it here. A bearer opens. A note is accepted, and only a hash is kept."],
] as const;

/** The private path, in order. Swap and a plain USDC send stay on their own rails. */
export function SendaPrivate() {
  const [kind, setKind] = useState<"bearer" | "notes">("bearer");
  const [code, setCode] = useState("");

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-6 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Make it. Hand it. They open it.</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">A bearer is USDC inside a code. A note is a denomination the mint signed without seeing the serial. Swap, a wallet send, and the devnet key stay on their own pages.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/wallet" className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Swap</Link>
          <Link to="/payments" className="inline-flex h-10 items-center rounded-full border border-white/15 px-4 text-sm">Send</Link>
          <Link to="/payments/network" className="inline-flex h-10 items-center rounded-full border border-white/15 px-4 text-sm">Move</Link>
        </div>
        <ol className="mt-6 grid gap-2 sm:grid-cols-3">
          {PATH.map(([n, title, line]) => (
            <li key={n} className="rounded-2xl border border-white/10 bg-[#10131c] px-3 py-3">
              <p className="font-mono text-[11px] text-[#d7e36a]">{n} {title}</p>
              <p className="mt-1 text-xs leading-relaxed text-white/50">{line}</p>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={() => setKind("bearer")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "bearer" ? "bg-[#d7e36a] text-black" : "bg-white/10"}`}>Bearer</button>
          <button type="button" onClick={() => setKind("notes")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "notes" ? "bg-[#d7e36a] text-black" : "bg-white/10"}`}>Notes</button>
        </div>
        <div className="mt-4">
          {kind === "bearer" ? <BearMake /> : <PrivateNote />}
        </div>
        <form
          className="mt-4 rounded-[28px] border border-white/10 bg-[#10131c] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const opened = openBearer(code);
            if (!opened) {
              toast.error("That is not a bearer. A note is accepted in the box above.");
              return;
            }
            window.location.assign(`${window.location.origin}${bearerLink(opened.secret, opened.label)}`);
          }}
        >
          <p className="font-mono text-[11px] text-[#d7e36a]">3 Receive</p>
          <h2 className="mt-1 text-2xl font-semibold">Open a bearer you were handed</h2>
          <p className="mt-1 text-sm text-white/50">Paste the link, or load the photo of the code. The key stays in this browser.</p>
          <div className="mt-3">
            <PayScan
              onCode={(text) => {
                const opened = openBearer(text);
                if (!opened) {
                  toast.error("That photo is not a SENDAPrivate bearer.");
                  return;
                }
                window.location.assign(`${window.location.origin}${bearerLink(opened.secret, opened.label)}`);
              }}
            />
          </div>
          <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste the bearer" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          <button type="submit" className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open it</button>
        </form>
        <div className="mt-8">
          <p className="text-xs text-white/40">A series is the same bearer, split into more than one code, after one instrument works.</p>
          <SeriesLaunch />
        </div>
      </div>
    </main>
  );
}
