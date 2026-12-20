import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BearerGate } from "@/components/bearer-gate";
import { BearerWidget } from "@/components/bearer-widget";
import { bearBag, bearerSol, coverForNewCode, makeBear, releaseBear, depositBear, payBear, splitSeries, type Bear } from "@/lib/bear";
import { bearerLink, bearerToken, cleanLabel, openBearer, twinShares, type Carrier } from "@/lib/bear-link";
import { dropBear, keepBear, keptBears, stampBear, type InstrumentKind } from "@/lib/bear-book";
import { agreeBearer, bearerAgreed } from "@/lib/bearer-terms";
import { chainRpc, connectPhantom, readChain, type ChainToken } from "@/lib/phantom";
import { explainPayment } from "@/lib/payment-error";
import { useWalletCtx } from "@/lib/wallet-context";
import { seatLabel } from "@/lib/wallets";
import { PayQr } from "@/components/pay-qr";

const NOTES = [1, 5, 10, 20, 50, 100] as const;
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const KINDS: { id: InstrumentKind; label: string; line: string }[] = [
  { id: "ticket", label: "Bearer ticket — one full claim", line: "One bearer ticket. The first full sweep claims everything on it." },
  { id: "voucher", label: "Bearer voucher — fixed-size repeat claims", line: "Each claim takes the amount above. The rest stays in the code until it is gone." },
  { id: "time", label: "Bearer time note — app unlock date", line: "This app will not open it before the date. Anyone holding the secret can bypass that with another Solana tool. It is a scheduled gift, not a vault." },
  { id: "split", label: "Bearer split set — divide across tickets", line: "Fund it once. Divide cuts that USDC across new tickets. Each new ticket is its own code." },
];

type Issued = {
  bear: Bear;
  label: string;
  carrier: Carrier;
  href: string;
  token: string;
  usd: number | null;
  sol: number | null;
  signature: string;
  state: "empty" | "checking" | "funded" | "claimed";
  holds: string;
  kind: InstrumentKind;
  face: number;
  piece: "single" | "twin";
  unlock: number;
  slice: number;
  parts: number;
  noteShare: string;
  cardShare: string;
  kept: string;
};

async function readHold(address: string): Promise<{ usd: number; sol: number; holds: string }> {
  const [bag, sol] = await Promise.all([bearBag(address), bearerSol(address)]);
  const usd = bag.find((row) => row.symbol === "USDC")?.ui ?? 0;
  const holds = bag.map((row) => `${row.ui} ${row.symbol}`).join(" · ");
  return { usd, sol, holds };
}

async function landed(signature: string): Promise<boolean> {
  for (let i = 0; i < 8; i += 1) {
    const status = (await chainRpc("getSignatureStatuses", [[signature]]).catch(() => null)) as { value?: Array<{ err?: unknown; confirmationStatus?: string } | null> } | null;
    const row = status?.value?.[0];
    if (row?.err) return false;
    if (row?.confirmationStatus === "confirmed" || row?.confirmationStatus === "finalized") return true;
    await new Promise((resolve) => window.setTimeout(resolve, 1200));
  }
  return false;
}

export function BearMake({ usd, locked = false }: { usd?: number; locked?: boolean }) {
  const w = useWalletCtx();
  const linked = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [amount, setAmount] = useState(usd ? String(usd) : "0.01");
  const [label, setLabel] = useState("");
  const [carrier, setCarrier] = useState<Carrier>("qr");
  const [rows, setRows] = useState<Issued[]>([]);
  const [busy, setBusy] = useState("");
  const [gate, setGate] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [choices, setChoices] = useState<ChainToken[]>([]);
  const [mint, setMint] = useState(USDC);
  const [cover, setCover] = useState("");
  const [kind, setKind] = useState<InstrumentKind>("ticket");
  const [piece, setPiece] = useState<"single" | "twin">("single");
  const [unlock, setUnlock] = useState("");
  const [parts, setParts] = useState(2);
  const [solBal, setSolBal] = useState<number | null>(null);
  const walletName = seatLabel(w.w.links).name || "Wallet";

  useEffect(() => {
    const saved = keptBears(linked)
      .map((row) => {
        const bear = openBearer(row.token);
        if (!bear) return null;
        const issued: Issued = {
          bear,
          label: bear.label,
          carrier: row.carrier,
          href: row.piece === "twin" && row.noteShare ? row.noteShare : `${window.location.origin}/c/${encodeURIComponent(row.token)}`,
          token: row.piece === "twin" && row.cardShare ? row.cardShare : row.token,
          usd: null,
          sol: null,
          signature: row.signature,
          state: row.signature ? "checking" : "empty",
          holds: "",
          kind: row.kind || "ticket",
          face: row.face || 0,
          piece: row.piece || "single",
          unlock: row.unlock || 0,
          slice: row.slice || 0,
          parts: row.parts || 2,
          noteShare: row.noteShare || "",
          cardShare: row.cardShare || "",
          kept: row.token,
        };
        return issued;
      })
      .filter((row): row is Issued => Boolean(row));
    setRows(saved);
    if (linked) {
      for (const row of keptBears("")) {
        if (!row.owner) stampBear(row.token, { owner: linked });
      }
    }
    for (const row of saved) void refresh(row.bear.address);
  }, [linked]);

  useEffect(() => {
    if (!linked) return;
    void readChain(linked).then((bag) => {
      setChoices(bag.tokens);
      setMint((cur) => (bag.tokens.some((token) => token.mint === cur) ? cur : bag.tokens[0]?.mint || USDC));
    }).catch(() => undefined);
  }, [linked]);

  useEffect(() => {
    void coverForNewCode().then((row) => setCover(row.sol.toFixed(4))).catch(() => setCover(""));
    if (!bearerAgreed()) setGate(true);
  }, []);

  useEffect(() => {
    if (!linked) {
      setSolBal(null);
      return;
    }
    void chainRpc("getBalance", [linked, { commitment: "confirmed" }])
      .then((row) => setSolBal(Number((row as { value?: number })?.value || 0) / 1e9))
      .catch(() => setSolBal(null));
  }, [linked]);

  function guard(run: () => void) {
    if (bearerAgreed()) {
      run();
      return;
    }
    setPending(() => run);
    setGate(true);
  }

  function issue() {
    guard(issueNow);
  }

  function issueNow() {
    const next = makeBear();
    const note = cleanLabel(label);
    const link = `${window.location.origin}${bearerLink(next.secret, note)}`;
    const shares = piece === "twin" ? twinShares(next.secret) : null;
    const face = Number(amount);
    const when = kind === "time" ? Date.parse(unlock) : 0;
    const row: Issued = {
      bear: next,
      label: note,
      carrier: piece === "twin" ? "token" : carrier,
      href: shares ? shares.note : link,
      token: shares ? shares.card : bearerToken(next.secret, note),
      usd: 0,
      sol: 0,
      signature: "",
      state: "empty",
      holds: "",
      kind,
      face: Number.isFinite(face) ? face : 0,
      piece,
      unlock: Number.isFinite(when) ? when : 0,
      slice: kind === "voucher" && Number.isFinite(face) ? face : 0,
      parts: kind === "split" ? parts : 2,
      noteShare: shares?.note || "",
      cardShare: shares?.card || "",
      kept: bearerToken(next.secret, note),
    };
    setRows((list) => [row, ...list]);
    keepBear({
      owner: linked,
      token: row.kept,
      carrier: row.carrier,
      signature: "",
      at: Date.now(),
      kind: row.kind,
      face: row.face,
      piece: row.piece,
      unlock: row.unlock,
      slice: row.slice,
      parts: row.parts,
      noteShare: row.noteShare,
      cardShare: row.cardShare,
    });
    toast.success(piece === "twin" ? "Twin made. The note and the key card are separate. It holds nothing until you fund it." : "Instrument made. It holds nothing until you fund it.");
    window.setTimeout(() => document.getElementById("bearer-live")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  function patch(address: string, next: Partial<Issued>) {
    setRows((list) => list.map((row) => (row.bear.address === address ? { ...row, ...next } : row)));
  }

  async function refresh(address: string) {
    try {
      const held = await readHold(address);
      setRows((list) => list.map((row) => {
        if (row.bear.address !== address) return row;
        return { ...row, usd: held.usd, sol: held.sol, holds: held.holds, state: held.holds ? "funded" : "empty" };
      }));
      return held;
    } catch (error) {
      toast.error(explainPayment(error));
      return null;
    }
  }

  async function fund(row: Issued) {
    guard(() => void fundNow(row));
  }

  async function fundNow(row: Issued) {
    const n = locked && usd ? usd : Number(amount);
    if (!(n > 0)) {
      toast.error("Enter an amount.");
      return;
    }
    const useMint = locked ? USDC : mint;
    const picked = choices.find((token) => token.mint === useMint);
    const symbol = locked ? "USDC" : picked?.symbol || "USDC";
    const decimals = picked && picked.decimals > 0 ? picked.decimals : 6;
    setBusy(row.bear.address);
    patch(row.bear.address, { state: "checking" });
    try {
      const owner = await connectPhantom();
      const signature = await depositBear({ owner, bear: row.bear.address, mint: useMint, symbol, amount: n, decimals });
      stampBear(row.kept, { owner, signature });
      const ok = await landed(signature);
      const held = await refresh(row.bear.address);
      if (!held) return;
      patch(row.bear.address, { signature, state: held.holds ? "funded" : "empty" });
      if (!ok || !held.holds) {
        toast.error(ok ? "The signature confirmed, and this code still reads empty." : "The signature did not confirm. Nothing was added.");
        return;
      }
      toast.success(`${held.holds} is in the code. ${signature.slice(0, 8)}…`);
    } catch (error) {
      patch(row.bear.address, { state: "empty" });
      toast.error(explainPayment(error));
    } finally {
      setBusy("");
    }
  }

  async function redeem(row: Issued) {
    guard(() => void redeemNow(row));
  }

  async function redeemNow(row: Issued) {
    if (row.kind === "time" && row.unlock > Date.now()) {
      const when = new Date(row.unlock).toLocaleString();
      toast.error(`This app will not open this time note before ${when}. Another Solana tool can, if it has the secret. Nothing was signed.`);
      return;
    }
    setBusy(row.bear.address);
    try {
      const who = await connectPhantom();
      if (row.kind === "voucher" && row.slice > 0 && (row.usd ?? 0) > row.slice) {
        const signature = await payBear({ secret: row.bear.secret, to: who, usd: row.slice });
        await refresh(row.bear.address);
        patch(row.bear.address, { signature });
        toast.success(`Claimed $${row.slice}. The rest stayed in the code. ${signature.slice(0, 8)}…`);
        return;
      }
      const signature = await releaseBear({ secret: row.bear.secret, to: who, allowWallet: true });
      await refresh(row.bear.address);
      patch(row.bear.address, { signature, state: "empty" });
      toast.success(`Redeemed into ${walletName}. ${signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy("");
    }
  }

  async function divide(row: Issued) {
    guard(() => void divideNow(row));
  }

  async function divideNow(row: Issued) {
    const count = Math.max(2, Math.min(6, row.parts || parts));
    const each = (row.usd || row.face || 0) / count;
    if (!(each >= 0.01)) {
      toast.error("Fund it first. Each piece needs at least one cent.");
      return;
    }
    setBusy(row.bear.address);
    try {
      const made = await splitSeries({ secret: row.bear.secret, usd: each, count: count - 1, label: row.label });
      const children: Issued[] = [];
      for (const ticket of made.tickets) {
        const opened = openBearer(ticket.link.startsWith("/") ? `${window.location.origin}${ticket.link}` : ticket.link);
        if (!opened) continue;
        const token = bearerToken(opened.secret, opened.label);
        const child: Issued = {
          bear: opened,
          label: opened.label || row.label,
          carrier: "qr",
          href: `${window.location.origin}${ticket.link.startsWith("/") ? ticket.link : bearerLink(opened.secret, opened.label)}`,
          token,
          usd: null,
          sol: null,
          signature: made.signature,
          state: "checking",
          holds: "",
          kind: "ticket",
          face: each,
          piece: "single",
          unlock: 0,
          slice: 0,
          parts: 2,
          noteShare: "",
          cardShare: "",
          kept: token,
        };
        keepBear({ owner: linked, token: child.token, carrier: "qr", signature: made.signature, at: Date.now(), kind: "ticket", face: each, piece: "single" });
        children.push(child);
      }
      setRows((list) => [...children, ...list]);
      await refresh(row.bear.address);
      toast.success(`Divided. ${children.length} new ticket${children.length === 1 ? "" : "s"}. ${made.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy("");
    }
  }

  return (
    <section id="make-cash" className="rounded-[28px] border border-[#c6a36a]/30 bg-[#101210] p-4">
      <BearerGate
        open={gate}
        onAgree={() => {
          agreeBearer();
          setGate(false);
          const go = pending;
          setPending(null);
          go?.();
        }}
        onClose={() => {
          setGate(false);
          setPending(null);
        }}
      />
      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">
        {walletName} · SOL {solBal == null ? "—" : solBal.toFixed(5)}
      </p>
      <label className="mt-3 block text-[11px] uppercase tracking-[0.16em] text-white/45">Instrument type</label>
      <select value={kind} onChange={(event) => setKind(event.target.value as InstrumentKind)} className="mt-1 h-12 w-full rounded-2xl border border-[#c6a36a] bg-[#16181a] px-3 text-sm outline-none">
        {KINDS.map((row) => (
          <option key={row.id} value={row.id}>{row.label}</option>
        ))}
      </select>
      <p className="mt-2 text-xs leading-relaxed text-white/45">{KINDS.find((row) => row.id === kind)?.line}</p>
      <label className="mt-4 block text-[11px] uppercase tracking-[0.16em] text-white/45">Amount</label>
      {locked ? (
        <p className="mt-1 font-mono text-5xl tracking-tight">${Number(usd || 0).toFixed(2)}</p>
      ) : (
        <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" aria-label="Amount" className="mt-1 h-14 w-full rounded-2xl border border-white/10 bg-black/40 px-3 font-mono text-3xl outline-none" />
      )}
      {!locked ? (
        <div className="mt-3">
          <p className="text-xs text-white/45">Bearer notes</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {NOTES.map((n) => (
              <button key={n} type="button" onClick={() => setAmount(String(n))} className={`h-9 rounded-full border px-3 text-sm ${amount === String(n) ? "border-[#d6ff4a] bg-[#d6ff4a] text-[#101210]" : "border-white/15"}`}>${n}</button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-white/40">A denomination is a cash-like bearer note in USDC. Custom amounts still work above.</p>
        </div>
      ) : null}
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {(choices.length ? choices : [{ mint: USDC, symbol: "USDC", ui: 0, decimals: 6 }]).map((token) => (
            <button key={token.mint} type="button" disabled={locked} onClick={() => setMint(token.mint)} className={`h-9 shrink-0 rounded-full px-3 text-sm ${mint === token.mint ? "bg-white text-black" : "bg-white/10"}`}>
              {token.symbol}{token.ui ? ` ${token.ui}` : ""}
            </button>
          ))}
        </div>
        <div className="shrink-0 rounded-2xl bg-[#d6ff4a] px-3 py-2 text-right text-[#101210]">
          <p className="font-mono text-sm font-semibold">+ {cover || "…"}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em]">SOL</p>
        </div>
      </div>
      <label className="mt-4 block text-[11px] uppercase tracking-[0.16em] text-white/45">Memo / purpose, travels with the claim link</label>
      <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Booth payout, team bonus, event credit" className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
      {kind === "time" ? (
        <label className="mt-3 block text-xs text-white/55">
          Unlock date
          <input type="datetime-local" value={unlock} onChange={(event) => setUnlock(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        </label>
      ) : null}
      {kind === "split" ? (
        <label className="mt-3 block text-xs text-white/55">
          Pieces after it is funded
          <input type="number" min={2} max={6} value={parts} onChange={(event) => setParts(Math.max(2, Math.min(6, Number(event.target.value) || 2)))} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        </label>
      ) : null}
      <label className="mt-4 block text-[11px] uppercase tracking-[0.16em] text-white/45">Twin note — two pieces, for storage amounts</label>
      <select value={piece} onChange={(event) => setPiece(event.target.value as "single" | "twin")} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-[#16181a] px-3 text-sm outline-none">
        <option value="single">Single note — one QR (spending amounts)</option>
        <option value="twin">Twin note — two pieces (storage amounts)</option>
      </select>
      <p className="mt-2 text-xs leading-relaxed text-white/40">A twin puts the claim on one piece and the key on the other. Lose either piece and this app cannot open it. There is no recovery. Do not twin money you cannot afford to lock. A single note is one QR.</p>
      {piece === "single" ? (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {([
            ["qr", "QR"],
            ["link", "Link"],
            ["token", "Token"],
          ] as const).map(([id, name]) => (
            <button key={id} type="button" onClick={() => setCarrier(id)} className={`h-12 rounded-2xl text-sm font-semibold ${carrier === id ? "bg-[#d6ff4a] text-[#101210]" : "border border-white/10 text-white/70"}`}>{name}</button>
          ))}
        </div>
      ) : null}
      <p className="mt-3 text-xs leading-relaxed text-white/45">Funding also places {cover || "a little"} SOL on the ticket so whoever claims needs no SOL of their own. That SOL is rent and the network fee. It is not taken out of the USDC.</p>
      <ol className="mt-3 space-y-1 text-xs leading-relaxed text-white/55">
        <li>1. Create the key on this device. It holds nothing yet.</li>
        <li>2. Fund it. {walletName} signs the USDC, plus the SOL that pays the later claim.</li>
        <li>3. Hand the link or the image. The claim line is on both.</li>
        <li>4. They open Reclaim, then Bearer, and the code writes the transfer into their wallet.</li>
      </ol>
      <button type="button" onClick={issue} className="mt-3 h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#101210]">Create instrument</button>
      <p className="mt-2 text-[11px] leading-relaxed text-white/35">Creating makes the key on this device and shows the QR. It holds no value until you fund it. Funding is a separate signature in {walletName}.</p>
      <ul id="my-cash" className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.bear.address}>
            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#d6ff4a]">{row.face ? `${row.face} ${row.kind}` : row.kind}{row.piece === "twin" ? " · twin" : ""}</p>
            <p className="mb-2 break-all font-mono text-[11px] leading-relaxed text-white/45">Ticket code {row.bear.address.replace(/(.{4})/g, "$1 ").trim()}</p>
            {row.piece === "twin" && row.cardShare ? (
              <div className="mb-2 grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-white/10 bg-black p-2 text-center">
                  <PayQr value={row.noteShare} className="mx-auto h-28 w-28" />
                  <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/45">Note</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-black p-2 text-center">
                  <PayQr value={row.cardShare} className="mx-auto h-28 w-28" />
                  <p className="mt-1 text-[10px] uppercase tracking-[0.14em] text-white/45">Key card</p>
                </div>
              </div>
            ) : null}
            <BearerWidget
              row={{ address: row.bear.address, label: row.label, carrier: row.piece === "twin" ? "qr" : row.carrier, href: row.piece === "twin" ? row.noteShare : row.href, token: row.piece === "twin" ? row.cardShare : row.token, usd: row.usd, sol: row.sol, holds: row.holds, signature: row.signature, state: row.state }}
              busy={busy !== ""}
              fundLabel={`Fund with ${walletName}`}
              linkLabel={row.piece === "twin" ? "Copy note" : "Copy claim link"}
              secretLabel={row.piece === "twin" ? "Copy key card" : "Copy secret"}
              kind={row.kind === "voucher" || row.kind === "time" || row.kind === "split" ? row.kind : "ticket"}
              piece={row.piece}
              unlock={row.unlock}
              parts={row.parts}
              onFund={() => void fund(row)}
              onRedeem={() => void redeem(row)}
              onRead={() => void refresh(row.bear.address).then((held) => held && toast.message(held.usd > 0 ? `$${held.usd.toFixed(2)} is still in this code. Nothing was spent.` : "This code shows no USDC. That is not the same as someone claiming it. The address above is the one to check."))}
              onDestroy={() => {
                if (row.usd && row.usd > 0) return;
                dropBear(row.kept);
                setRows((list) => list.filter((item) => item.bear.address !== row.bear.address));
                toast.message("Destroyed on this screen. If you did not copy it, that code is gone.");
              }}
            />
            {row.kind === "split" && (row.usd || 0) > 0 ? (
              <button type="button" disabled={busy !== ""} onClick={() => void divide(row)} className="mt-2 h-11 w-full rounded-full bg-[#c6a36a] text-sm font-semibold text-[#101210] disabled:opacity-40">Divide across tickets</button>
            ) : null}
            <p className="mt-2 text-[11px] leading-relaxed text-white/40">
              {solBal == null ? "Connect a wallet to see if funding fits." : `${walletName} holds ${solBal.toFixed(5)} SOL. Funding adds about ${cover || "0"} SOL beside the USDC so the claim does not need the holder’s SOL. Nothing is signed until you fund it.`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
