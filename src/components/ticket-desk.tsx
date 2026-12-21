import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownToLine, Plus, StickyNote, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { PayScan } from "@/components/pay-scan";
import { SealedOpen } from "@/components/senda-private";
import { PrivateNote } from "@/components/private-note";
import { SeriesLaunch } from "@/components/series-launch";
import { bearBag, bearerSol } from "@/lib/bear";
import { keptBears, noteEmptied } from "@/lib/bear-book";
import { bearerLink, joinTwin, openBearer } from "@/lib/bear-link";
import { lineJoin, openSealed, sealedBlob } from "@/lib/seal";
import { useWalletCtx } from "@/lib/wallet-context";

function money(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function openSame(text: string) {
  const trimmed = text.trim();
  if (sealedBlob(trimmed)) {
    toast.message("That picture is sealed. The key stays on this page.");
    return;
  }
  const opened = openBearer(trimmed);
  if (!opened) {
    toast.error("That is not a bearer. A link, a token, and a photo of the QR are the same key.");
    return;
  }
  window.location.assign(`${window.location.origin}${bearerLink(opened.secret, opened.label)}`);
}

const PATH = [
  ["1", "Make", "Issue the instrument. A bearer is a code. A note is a blinded serial."],
  ["2", "Hand", "Show the QR, or copy the note. That handoff is the payment."],
  ["3", "Receive", "The other person pastes it here. A bearer opens. A note is accepted, and only a hash is kept."],
] as const;

/** Tickets sit on the private desk. The bearer, the note, and the claim stay. */
export function TicketDesk() {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [kind, setKind] = useState<"bearer" | "notes">("bearer");
  const [code, setCode] = useState("");
  const [notePiece, setNotePiece] = useState("");
  const [cardPiece, setCardPiece] = useState("");
  const [check, setCheck] = useState("");
  const [face, setFace] = useState("");
  const [scan, setScan] = useState(false);
  const [book, setBook] = useState({ held: 0, sol: 0, faces: 0, empty: 0, sealed: 0, n: 0, at: "" });
  const [openKey, setOpenKey] = useState("");
  const [live, setLive] = useState<Uint8Array | null>(null);

  useEffect(() => {
    let stop = false;
    const rows = keptBears(owner);
    void (async () => {
      let held = 0;
      let sol = 0;
      let faces = 0;
      let empty = 0;
      let sealed = 0;
      for (const row of rows) {
        if (row.token.startsWith("vl1.") || row.token.startsWith("vt1.")) {
          sealed += 1;
          continue;
        }
        const opened = openBearer(row.token);
        if (!opened) continue;
        faces += row.face || 0;
        try {
          const [bag, engine] = await Promise.all([bearBag(opened.address), bearerSol(opened.address)]);
          const usd = bag.find((piece) => piece.symbol === "USDC")?.ui ?? 0;
          held += usd;
          sol += engine;
          if (!(usd > 0)) empty += 1;
          noteEmptied(opened.address, row.kind || opened.label || "Bearer", usd);
        } catch {
          /* A failed read is not an empty ticket. */
        }
      }
      if (!stop) setBook({ held, sol, faces, empty, sealed, n: rows.length, at: new Date().toISOString().slice(0, 19).replace("T", " ") });
    })();
    return () => {
      stop = true;
    };
  }, [owner, kind]);

  function go(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function look(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const opened = openBearer(trimmed);
    const address = opened?.address || (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed) ? trimmed : "");
    if (sealedBlob(trimmed)) {
      setFace("That picture is sealed. Checking does not open it, and the key is not put in the address.");
      return;
    }
    if (!address) {
      setFace("That is not a ticket code or a claim link. Nothing was spent.");
      return;
    }
    try {
      const [bag, sol] = await Promise.all([bearBag(address), bearerSol(address)]);
      const usd = bag.find((piece) => piece.symbol === "USDC")?.ui ?? 0;
      const holds = bag.map((piece) => `${piece.ui} ${piece.symbol}`).join(" · ") || "$0.00";
      const local = keptBears("").find((row) => openBearer(row.token)?.address === address);
      const name = local?.kind || "bearer";
      setFace(`${holds} · ${sol.toFixed(5)} SOL · ${name} · ${usd > 0 ? "funded" : "empty"}. Checking does not spend it.`);
    } catch (error) {
      setFace(error instanceof Error ? error.message : "The address did not answer. Nothing was spent.");
    }
  }

  const outstanding = book.held;
  const backed = book.faces <= 0 || book.held + 0.009 >= Math.min(book.faces, book.held + book.faces);

  return (
    <main className="min-h-dvh bg-[#101210] px-4 py-6 text-[#e7e2d6]">
      <div className="mx-auto max-w-3xl">
        <div className="flex gap-3">
          <div className="w-1 self-stretch rounded-full bg-[#d6ff4a]" />
          <div>
            <h1 className="text-4xl font-semibold tracking-tight text-white">Tickets</h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/60">Money that moves by hand. Tickets and private notes hold real USDC. Whoever holds one holds the value.</p>
          </div>
        </div>

        <div className="mt-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-white/40">The ticket is the money</p>
            <p className="mt-2 text-xs uppercase tracking-[0.14em] text-white/45">Cash you hold</p>
            <p className="font-mono text-5xl tracking-tight text-white">{money(book.held)}</p>
          </div>
          <p className="text-right text-[10px] uppercase tracking-[0.16em] text-[#c6a36a]">Bearer cash · on this device</p>
        </div>

        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {([
            ["Make cash", Plus, () => { setKind("bearer"); go("make-cash"); }],
            ["Claim", ArrowDownToLine, () => go("receive")],
            ["Notes", StickyNote, () => { setKind("notes"); go("ticket-body"); }],
            ["My cash", WalletCards, () => { setKind("bearer"); go("my-cash"); }],
          ] as const).map(([label, Icon, run], index) => (
            <button key={label} type="button" onClick={run} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-[#16181a] px-1 text-[11px] font-semibold text-white">
              <span className={`grid h-9 w-9 place-items-center rounded-full ${index === 0 ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10 text-white"}`}><Icon className="h-4 w-4" /></span>
              {label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-white/45">
          {book.n === 0
            ? "No cash on this device yet. Make a note below and fund it once. From then it moves hand to hand. Whoever holds it holds the value."
            : `${book.n} on this phone. ${money(book.held)} is sitting on those addresses. ${book.sol.toFixed(4)} SOL is beside it. ${book.empty} ${book.empty === 1 ? "is" : "are"} still empty.${book.sealed ? ` ${book.sealed} sealed ${book.sealed === 1 ? "picture stays" : "pictures stay"} closed on this read.` : ""}`}
        </p>

        <section className="mt-4 rounded-[28px] border border-[#c6a36a]/50 bg-[#14160f] p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#d6ff4a]">Backing</p>
            <p className="text-[11px] text-[#d6ff4a]">{book.held > 0 && backed ? "On the tickets" : "Read from the addresses"}</p>
          </div>
          <p className="mt-2 text-sm text-white/70">
            Each ticket is its own address. {money(book.faces)} face value on this phone · {money(book.held)} USDC on those addresses · {book.sol.toFixed(4)} SOL beside them · {money(outstanding)} still outstanding.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {([
              ["Issued", money(book.faces || book.held)],
              ["On the tickets", money(book.held)],
              ["Outstanding", money(outstanding)],
            ] as const).map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 px-3 py-2">
                <p className="text-[10px] uppercase tracking-[0.14em] text-white/40">{label}</p>
                <p className="mt-1 font-mono text-xl text-white">{value}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-white/40">
            Read on-chain{book.at ? ` at ${book.at} UTC` : ""} from the ticket addresses this phone still has the code for. There is no house pool. Empty tickets are not money.
          </p>
        </section>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => { setKind("bearer"); go("make-cash"); }} className="h-10 rounded-full bg-[#d6ff4a] px-4 text-sm font-semibold text-[#101210]">Create</button>
          <button type="button" onClick={() => go("receive")} className="h-10 rounded-full bg-white/10 px-4 text-sm font-semibold">Redeem</button>
          <button type="button" onClick={() => { setKind("bearer"); go("my-cash"); }} className="h-10 rounded-full bg-white/10 px-4 text-sm font-semibold">My tickets</button>
          <button type="button" onClick={() => { setKind("notes"); go("ticket-body"); }} className="h-10 rounded-full bg-white/10 px-4 text-sm font-semibold">Notes</button>
        </div>

        <form
          className="mt-4 rounded-[28px] border border-white/10 bg-[#16181a]/80 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void look(check);
          }}
        >
          <p className="text-[11px] uppercase tracking-[0.16em] text-white/45">Check a printed note — no spend</p>
          <input value={check} onChange={(event) => setCheck(event.target.value)} placeholder="Note number — the code under a note’s QR, or the claim link" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="submit" className="h-12 rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#101210]">Check note</button>
            <button type="button" onClick={() => setScan((on) => !on)} className="h-12 rounded-full border border-white/15 text-sm font-semibold">Scan a note</button>
          </div>
          {scan ? <div className="mt-3"><PayScan onCode={(text) => { setCheck(text); void look(text); }} /></div> : null}
          {face ? <p className="mt-3 text-sm text-white/70">{face}</p> : null}
          <p className="mt-3 text-[11px] leading-relaxed text-white/35">Checking shows the public face — amount, kind, status — and never spends it.</p>
        </form>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/wallet" className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Swap</Link>
          <Link to="/payments" className="inline-flex h-10 items-center rounded-full border border-white/15 px-4 text-sm">Send</Link>
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-3">
          {PATH.map(([n, title, line]) => (
            <li key={n} className="rounded-2xl border border-white/10 bg-[#16181a] px-3 py-3">
              <p className="font-mono text-[11px] text-[#d6ff4a]">{n} {title}</p>
              <p className="mt-1 text-xs leading-relaxed text-white/50">{line}</p>
            </li>
          ))}
        </ol>
        <div id="ticket-body" className="mt-6 flex gap-2">
          <button type="button" onClick={() => setKind("bearer")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "bearer" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Bearer</button>
          <button type="button" onClick={() => setKind("notes")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "notes" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Notes</button>
        </div>
        <div className="mt-4">
          {kind === "bearer" ? <Link to="/private" className="flex h-12 items-center justify-center rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#101210]">Open Bearer</Link> : <PrivateNote />}
        </div>
        <form
          id="receive"
          className="mt-4 rounded-[28px] border border-white/10 bg-[#16181a] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = code.trim();
            const blob = sealedBlob(trimmed);
            if (!blob) {
              openSame(trimmed);
              return;
            }
            void openSealed(blob, openKey.trim()).then((secret) => {
              if (!secret) {
                toast.error(blob.startsWith("vt1.") ? "That PIN does not open it. Nothing was spent." : "That key does not open it. Nothing was spent.");
                return;
              }
              setOpenKey("");
              setLive(secret);
              toast.success("Open. The picture stays sealed.");
            });
          }}
        >
          <p className="font-mono text-[11px] text-[#d6ff4a]">3 Receive</p>
          <h2 className="mt-1 text-2xl font-semibold text-white">Open what you were handed</h2>
          <p className="mt-1 text-sm text-white/50">A tap, a paste, and a photo of the QR open the same code. The claim spends the SOL already inside it.</p>
          <div className="mt-3">
            <PayScan onCode={(text) => {
              const blob = sealedBlob(text);
              if (blob) {
                setCode(blob);
                setLive(null);
                toast.message(blob.startsWith("vt1.") ? "Vault. Enter the PIN. The picture is not enough." : "Veil. Enter the opening key. The picture is not enough.");
                return;
              }
              openSame(text);
            }} />
          </div>
          <input value={code} onChange={(event) => { setCode(event.target.value); setLive(null); }} placeholder="Paste the link or the token" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          {sealedBlob(code) ? <input value={openKey} onChange={(event) => setOpenKey(sealedBlob(code)?.startsWith("vt1.") ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)} inputMode={sealedBlob(code)?.startsWith("vt1.") ? "numeric" : "text"} autoComplete="off" placeholder={sealedBlob(code)?.startsWith("vt1.") ? "6-digit PIN" : "Opening key"} className="mt-2 h-12 w-full rounded-2xl border border-[#d6ff4a]/40 bg-black/30 px-3 font-mono text-sm outline-none" /> : null}
          <button type="submit" className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open it</button>
          {live ? <SealedOpen secret={live} /> : null}
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#c6a36a]">Twin — both pieces</p>
            <input value={notePiece} onChange={(event) => setNotePiece(event.target.value)} placeholder="Note piece" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <input value={cardPiece} onChange={(event) => setCardPiece(event.target.value)} placeholder="Key card" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <button
              type="button"
              onClick={() => {
                const left = notePiece.trim();
                const right = cardPiece.trim();
                if (/^[wpr]1\./.test(left) && /^[wpr]1\./.test(right)) {
                  const secret = lineJoin(left, right);
                  if (!secret) {
                    toast.error("Those two shares do not open it. Nothing was spent.");
                    return;
                  }
                  setLive(secret);
                  toast.success("Open. The key is in memory. It is not in the address.");
                  return;
                }
                const joined = joinTwin(left, right);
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
