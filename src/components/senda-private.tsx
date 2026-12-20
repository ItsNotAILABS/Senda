import { useState } from "react";
import { toast } from "sonner";
import { BearMake } from "@/components/bear-make";
import { PayScan } from "@/components/pay-scan";
import { PrivateNote } from "@/components/private-note";
import { SeriesLaunch } from "@/components/series-launch";
import { bearerLink, joinTwin, openBearer } from "@/lib/bear-link";

function openSame(text: string) {
  const opened = openBearer(text);
  if (!opened) {
    toast.error("That is not a bearer. A link, a token, and a photo of the QR are the same key.");
    return;
  }
  window.location.assign(`${window.location.origin}${bearerLink(opened.secret, opened.label)}`);
}

/** SENDAPrivate. The bearer, the note, and the claim. Tickets are a separate tab. */
export function SendaPrivate() {
  const [kind, setKind] = useState<"bearer" | "notes">("bearer");
  const [code, setCode] = useState("");
  const [notePiece, setNotePiece] = useState("");
  const [cardPiece, setCardPiece] = useState("");

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-6 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate · Alpha</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">A bearer. The code is the money.</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">The server never sees the key. Handing the code is the payment. Putting money in, and taking it out, are the transactions.</p>
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={() => setKind("bearer")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "bearer" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Bearer</button>
          <button type="button" onClick={() => setKind("notes")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "notes" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Notes</button>
        </div>
        <div className="mt-4">{kind === "bearer" ? <BearMake /> : <PrivateNote />}</div>
        <form
          className="mt-4 rounded-[28px] border border-white/10 bg-[#10131c] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            openSame(code);
          }}
        >
          <p className="font-mono text-[11px] text-[#d7e36a]">Receive</p>
          <h2 className="mt-1 text-2xl font-semibold">Open what you were handed</h2>
          <p className="mt-1 text-sm text-white/50">A tap, a paste, and a photo of the QR open the same code.</p>
          <div className="mt-3"><PayScan onCode={(text) => openSame(text)} /></div>
          <input value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste the link or the token" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          <button type="submit" className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open it</button>
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#c6a36a]">Twin — both pieces</p>
            <input value={notePiece} onChange={(event) => setNotePiece(event.target.value)} placeholder="Note piece" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <input value={cardPiece} onChange={(event) => setCardPiece(event.target.value)} placeholder="Key card" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <button
              type="button"
              onClick={() => {
                const joined = joinTwin(notePiece, cardPiece);
                if (!joined) {
                  toast.error("Those two pieces do not make a bearer. Nothing was spent.");
                  return;
                }
                openSame(bearerLink(joined.secret));
              }}
              className="mt-2 h-11 rounded-full border border-[#c6a36a] px-4 text-sm font-semibold text-[#c6a36a]"
            >
              Open both pieces
            </button>
          </div>
        </form>
        <div className="mt-8">
          <p className="text-xs text-white/40">A series is the same bearer, split into more than one code, after one instrument works.</p>
          <SeriesLaunch />
        </div>
      </div>
    </main>
  );
}
