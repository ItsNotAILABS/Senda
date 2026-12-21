import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { BearerGate } from "@/components/bearer-gate";
import { BearerWidget } from "@/components/bearer-widget";
import { bearBag, bearerSol, coverForNewCode, makeBear, releaseBear, depositBear, payBear, splitSeries, type Bear } from "@/lib/bear";
import { bearerLink, bearerToken, cleanLabel, openBearer, twinShares, type Carrier } from "@/lib/bear-link";
import { dropBear, keepBear, keptBears, stampBear, type InstrumentKind, type KeptBear } from "@/lib/bear-book";
import { agreeBearer, bearerAgreed } from "@/lib/bearer-terms";
import { chainRpc, connectPhantom, readChain, type ChainToken } from "@/lib/phantom";
import { settleWitness } from "@/lib/bear-run";
import { explainPayment } from "@/lib/payment-error";
import { useWalletCtx } from "@/lib/wallet-context";
import { seatLabel } from "@/lib/wallets";
import { fileCode } from "@/lib/bear-vault";
import { instrumentLine } from "@/lib/bear-stack";
import { lineJoin, lineSplit, openSealed, sealVault, sealVeilStrong } from "@/lib/seal";
import { PayQr } from "@/components/pay-qr";

const NOTES = [1, 5, 10, 20, 50, 100] as const;
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const KINDS: { id: InstrumentKind; label: string; line: string }[] = [
  { id: "ticket", label: "Bearer ticket — one full claim", line: "One bearer ticket. The first full sweep claims everything on it." },
  { id: "voucher", label: "Bearer voucher — fixed-size repeat claims", line: "Each claim takes the amount above. The rest stays in the code until it is gone." },
  { id: "time", label: "Bearer time note — app unlock date", line: "This app will not open it before the date. Anyone holding the secret can bypass that with another Solana tool. It is a scheduled gift, not a vault." },
  { id: "split", label: "Bearer split set — divide across tickets", line: "Fund it once. Divide cuts that USDC across new tickets. Each new ticket is its own code." },
  { id: "veil", label: "Veil — the picture is not the key", line: "The QR is sealed. The opening key is shown once, beside it, and it is not in the picture. The chain still shows the USDC move. A photo of the QR cannot spend it." },
  { id: "vault", label: "Vault — a PIN opens the token", line: "The token is sealed. A 6-digit PIN opens it. A wrong PIN returns nothing. The chain still shows the USDC move. The picture alone cannot spend it." },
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
  piece: "single" | "twin" | "line";
  unlock: number;
  slice: number;
  parts: number;
  noteShare: string;
  cardShare: string;
  kept: string;
  opening: string;
};

async function readHold(address: string): Promise<{ usd: number; sol: number; holds: string }> {
  const [bag, sol] = await Promise.all([bearBag(address), bearerSol(address)]);
  const usd = bag.find((row) => row.symbol === "USDC")?.ui ?? 0;
  const holds = bag.map((row) => `${row.ui} ${row.symbol}`).join(" · ");
  return { usd, sol, holds };
}

async function landed(signature: string): Promise<"final" | "failed" | "confirming"> {
  return settleWitness(signature);
}

function SealedCard({ row, onOpen }: { row: KeptBear; onOpen: (code: string) => void }) {
  const [code, setCode] = useState("");
  const vault = row.token.startsWith("vt1.");
  return (
    <li className="rounded-[28px] border border-white/10 bg-[#10131c] p-4">
      <p className="font-mono text-[11px] text-[#d7e36a]">{vault ? "Vault" : "Veil"}</p>
      <p className="mt-1 text-sm text-white/60">{vault ? "Enter the PIN. A wrong PIN returns nothing." : "Enter the opening key. The picture is not enough."}</p>
      <PayQr value={row.token} className="mx-auto mt-3 h-28 w-28" />
      <input value={code} onChange={(event) => setCode(vault ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)} inputMode={vault ? "numeric" : "text"} autoComplete="off" placeholder={vault ? "6-digit PIN" : "Opening key"} className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
      <button type="button" onClick={() => onOpen(code.trim())} className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open it</button>
    </li>
  );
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
  const [piece, setPiece] = useState<"single" | "twin" | "line">("single");
  const [unlock, setUnlock] = useState("");
  const [parts, setParts] = useState(2);
  const [vaultPin, setVaultPin] = useState("");
  const [sealed, setSealed] = useState<KeptBear[]>([]);
  const [shares, setShares] = useState<KeptBear[]>([]);
  const [second, setSecond] = useState("");
  const [burnFor, setBurnFor] = useState("");
  const [solBal, setSolBal] = useState<number | null>(null);
  const [owned, setOwned] = useState("");
  const walletName = seatLabel(w.w.links).name || "Wallet";

  useEffect(() => {
    const held: KeptBear[] = [];
    const lines: KeptBear[] = [];
    const saved = keptBears(linked)
      .map((row) => {
        if (row.token.startsWith("vl1.") || row.token.startsWith("vt1.")) {
          held.push(row);
          return null;
        }
        if (row.token.startsWith("w1.") || row.token.startsWith("p1.") || row.token.startsWith("r1.")) {
          lines.push(row);
          return null;
        }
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
          opening: "",
        };
        return issued;
      })
      .filter((row): row is Issued => Boolean(row));
    setRows(saved);
    setSealed(held);
    setShares(lines);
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

  useEffect(() => {
    let live = true;
    setOwned("");
    void instrumentLine({ data: { kind } })
      .then((row) => {
        if (live) setOwned(row.line);
      })
      .catch(() => {
        if (live) setOwned("");
      });
    return () => {
      live = false;
    };
  }, [kind]);

  function guard(run: () => void) {
    if (bearerAgreed()) {
      run();
      return;
    }
    setPending(() => run);
    setGate(true);
  }

  function issue() {
    guard(() => void issueNow());
  }

  async function issueNow() {
    const next = makeBear();
    const note = cleanLabel(label);
    const link = `${window.location.origin}${bearerLink(next.secret, note)}`;
    const sealedKind = kind === "veil" || kind === "vault";
    const shares = piece === "twin" && !sealedKind ? twinShares(next.secret) : null;
    const line = piece === "line" && !sealedKind ? lineSplit(next.secret) : null;
    const face = Number(amount);
    const when = kind === "time" ? Date.parse(unlock) : 0;
    let handed = line ? line.wallet : shares ? shares.note : link;
    let shown = line ? line.wallet : shares ? shares.card : bearerToken(next.secret, note);
    let opening = "";
    if (kind === "veil" || kind === "vault") {
      if (kind === "vault" && !/^\d{6}$/.test(vaultPin)) {
        toast.error("The vault takes a 6-digit PIN. A wrong PIN returns nothing.");
        return;
      }
      try {
        if (kind === "veil") {
          const sealed = await sealVeilStrong(next.secret);
          handed = sealed.blob;
          shown = sealed.blob;
          opening = sealed.key;
        } else {
          handed = sealVault(next.secret, vaultPin);
          shown = handed;
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "The seal did not close.");
        return;
      }
    }
    const row: Issued = {
      bear: next,
      label: note,
      carrier: sealedKind ? "qr" : piece === "twin" || piece === "line" ? "token" : carrier,
      href: handed,
      token: shown,
      usd: 0,
      sol: 0,
      signature: "",
      state: "empty",
      holds: "",
      kind,
      face: Number.isFinite(face) ? face : 0,
      piece: sealedKind ? "single" : piece,
      unlock: Number.isFinite(when) ? when : 0,
      slice: kind === "voucher" && Number.isFinite(face) ? face : 0,
      parts: kind === "split" ? parts : 2,
      noteShare: line ? line.pocket : sealedKind ? "" : shares?.note || "",
      cardShare: line ? line.paper : sealedKind ? "" : shares?.card || "",
      kept: line ? line.wallet : sealedKind ? shown : bearerToken(next.secret, note),
      opening,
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
      noteShare: line ? "" : row.noteShare,
      cardShare: line ? "" : row.cardShare,
    });
    void fileCode(row.kept);
    toast.success(kind === "veil" ? "Veil made. The picture is X25519 and ML-KEM-1024. Say the opening key. A photo cannot spend it." : kind === "vault" ? "Vault made. The PIN opens it. The picture does not." : line ? "Line made. This phone keeps one share. Write down the other two. Any two open it. One share cannot." : piece === "twin" ? "Twin made. The note and the key card are separate. It holds nothing until you fund it." : "Instrument made. It holds nothing until you fund it.");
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
      const owner = linked || (await connectPhantom());
      const signature = await depositBear({ owner, bear: row.bear.address, mint: useMint, symbol, amount: n, decimals });
      stampBear(row.kept, { owner, signature });
      const witness = await landed(signature);
      const held = await refresh(row.bear.address);
      if (!held) return;
      if (witness === "failed") {
        patch(row.bear.address, { signature, state: "empty" });
        toast.error("The chain rejected it. Nothing was added.");
        return;
      }
      if (held.holds) {
        patch(row.bear.address, { signature, state: "funded" });
        toast.success(`${held.holds} is in the code. ${signature.slice(0, 8)}…`);
        return;
      }
      patch(row.bear.address, { signature, state: "checking" });
      toast.message(witness === "final" ? "The signature confirmed, and this code still reads empty." : "Sent. Still confirming. Do not fund it again.");
    } catch (error) {
      patch(row.bear.address, { state: "empty" });
      toast.error(explainPayment(error));
    } finally {
      setBusy("");
    }
  }

  async function payPart(row: Issued, usd: number, to: string) {
    if (row.kind === "time" && row.unlock > Date.now()) {
      toast.error("This app will not pay from a time note before the date. Nothing was signed.");
      return;
    }
    setBusy(row.bear.address);
    try {
      const signature = await payBear({ secret: row.bear.secret, to, usd });
      await refresh(row.bear.address);
      patch(row.bear.address, { signature, state: "funded" });
      toast.success(`Paid $${usd.toFixed(2)}. The rest stayed in the code. ${signature.slice(0, 8)}…`);
    } catch (error) {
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
      const who = linked || (await connectPhantom());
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
          opening: "",
        };
        keepBear({ owner: linked, token: child.token, carrier: "qr", signature: made.signature, at: Date.now(), kind: "ticket", face: each, piece: "single" });
        void fileCode(child.token);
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
      {owned ? <p className="mt-2 text-xs leading-relaxed text-white/55">{owned}</p> : null}
      <p className="mt-2 text-xs leading-relaxed text-white/45">
        <Link to="/shield" className="text-[#d7e36a]">SendaShield</Link> still reads the fund after it lands.
      </p>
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
      {kind === "vault" ? (
        <label className="mt-3 block text-xs text-white/55">
          PIN that opens the token
          <input value={vaultPin} onChange={(event) => setVaultPin(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" placeholder="6 digits" className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-lg tracking-[0.4em] outline-none" />
        </label>
      ) : null}
      {kind === "split" ? (
        <label className="mt-3 block text-xs text-white/55">
          Pieces after it is funded
          <input type="number" min={2} max={6} value={parts} onChange={(event) => setParts(Math.max(2, Math.min(6, Number(event.target.value) || 2)))} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        </label>
      ) : null}
      {kind === "veil" || kind === "vault" ? (
        <p className="mt-4 text-xs leading-relaxed text-white/45">{kind === "veil" ? "The picture is sealed. The opening key is shown once, next to it. A photo of the QR cannot spend it." : "The picture is sealed. Only the 6-digit PIN opens it. A wrong PIN returns nothing."}</p>
      ) : (
        <>
      <label className="mt-4 block text-[11px] uppercase tracking-[0.16em] text-white/45">How the code is held</label>
      <select value={piece} onChange={(event) => setPiece(event.target.value as "single" | "twin" | "line")} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-[#16181a] px-3 text-sm outline-none">
        <option value="single">Single note — one QR (spending amounts)</option>
        <option value="twin">Twin note — two pieces (storage amounts)</option>
        <option value="line">Line — any two of three</option>
      </select>
      <p className="mt-2 text-xs leading-relaxed text-white/40">{piece === "line" ? "Three shares. This phone keeps the one tied to this wallet. You keep the pocket and the paper. Any two open the code. One share cannot. Lose two and the value is gone." : "A twin puts the claim on one piece and the key on the other. Lose either piece and this app cannot open it. There is no recovery. Do not twin money you cannot afford to lock. A single note is one QR."}</p>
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
        </>
      )}
      <p className="mt-3 text-xs leading-relaxed text-white/45">One signature puts the USDC in whole and {cover || "0.0016"} SOL beside it. That SOL is the engine. It is not taken out of the face amount. The claim spends it. Their wallet is not charged.</p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-4">
        <li className="rounded-2xl border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-white/70"><span className="block font-mono text-[10px] text-[#d7e36a]">1 Empty</span>The key is made here. It is not on the chain yet.</li>
        <li className="rounded-2xl border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-white/70"><span className="block font-mono text-[10px] text-[#d7e36a]">2 Fund</span>{walletName} signs the face value and the SOL engine.</li>
        <li className="rounded-2xl border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-white/70"><span className="block font-mono text-[10px] text-[#d7e36a]">3 Hand</span>A scan, a link, or a paste. That handoff is not a transaction.</li>
        <li className="rounded-2xl border border-white/10 bg-black/30 p-3 text-xs leading-relaxed text-white/70"><span className="block font-mono text-[10px] text-[#d7e36a]">4 Sweep</span>The first full claim takes everything. If the SOL is short, nothing moves.</li>
      </ol>
      <button type="button" onClick={issue} className="mt-3 h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#101210]">Create instrument</button>
      <p className="mt-2 text-[11px] leading-relaxed text-white/35">Creating makes the key on this device and shows the QR. It holds no value until you fund it. Funding is a separate signature in {walletName}.</p>
      <ul id="my-cash" className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.bear.address}>
            <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#d6ff4a]">{row.face ? `${row.face} ${row.kind}` : row.kind}{row.piece === "twin" ? " · twin" : row.piece === "line" ? " · line" : ""}</p>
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
            {row.opening ? <p className="mb-2 rounded-2xl border border-[#d7e36a]/40 bg-black/40 p-3 text-sm leading-relaxed text-white">Say this key. Do not put it in the photo. <span className="mt-1 block break-all font-mono text-[#d7e36a]">{row.opening}</span></p> : null}
            {row.piece === "line" && row.noteShare ? (
              <div className="mb-2 rounded-2xl border border-[#d7e36a]/40 bg-black/40 p-3 text-sm leading-relaxed text-white">
                <p>Write these down. This screen will not keep them. This phone keeps the wallet share only.</p>
                <p className="mt-2 break-all font-mono text-[11px] text-[#d7e36a]">Pocket {row.noteShare}</p>
                <p className="mt-2 break-all font-mono text-[11px] text-[#d7e36a]">Paper {row.cardShare}</p>
              </div>
            ) : null}
            <BearerWidget
              row={{ address: row.bear.address, label: row.label, carrier: row.piece === "twin" || row.piece === "line" ? "qr" : row.carrier, href: row.piece === "twin" ? row.noteShare : row.piece === "line" ? row.kept : row.href, token: row.piece === "twin" ? row.cardShare : row.piece === "line" ? row.kept : row.token, usd: row.usd, sol: row.sol, holds: row.holds, signature: row.signature, state: row.state }}
              busy={busy !== ""}
              fundLabel={`Fund with ${walletName}`}
              linkLabel={row.piece === "twin" ? "Copy note" : row.piece === "line" ? "Copy wallet share" : "Copy claim link"}
              secretLabel={row.kind === "veil" || row.kind === "vault" ? "Copy the sealed code" : row.piece === "twin" ? "Copy key card" : row.piece === "line" ? "Copy wallet share" : "Copy secret"}
              kind={row.kind === "voucher" || row.kind === "time" || row.kind === "split" ? row.kind : "ticket"}
              piece={row.piece === "line" ? "single" : row.piece}
              unlock={row.unlock}
              parts={row.parts}
              onFund={() => void fund(row)}
              onRedeem={() => void redeem(row)}
              onPay={(usd, to) => void payPart(row, usd, to)}
              onRead={() => void refresh(row.bear.address).then((held) => held && toast.message(held.usd > 0 ? `$${held.usd.toFixed(2)} is still in this code. Nothing was spent.` : "This code shows no USDC. That is not the same as someone claiming it. The address above is the one to check."))}
              onDestroy={() => {
                dropBear(row.kept);
                setRows((list) => list.filter((item) => item.bear.address !== row.bear.address));
                toast.message("Removed from this wallet. The value stays on the address. Anyone who still has the code can spend it.");
              }}
              onBurn={() => {
                if (burnFor !== row.bear.address) {
                  setBurnFor(row.bear.address);
                  toast.message("Destroy the value sends it to an address no one can spend. Tap again. Your wallet is not charged.");
                  return;
                }
                setBurnFor("");
                setBusy("burn");
                void releaseBear({ secret: row.bear.secret, to: "1nc1nerator11111111111111111111111111111111" })
                  .then((signature) => {
                    dropBear(row.kept);
                    setRows((list) => list.filter((item) => item.bear.address !== row.bear.address));
                    toast.success(`The value is gone. ${signature.slice(0, 8)}…`);
                  })
                  .catch((error) => toast.error(explainPayment(error)))
                  .finally(() => setBusy(""));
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
        {sealed.map((row) => (
          <SealedCard key={row.token} row={row} onOpen={(code) => {
            void openSealed(row.token, code).then((secret) => {
            if (!secret) {
              toast.error(row.token.startsWith("vt1.") ? "That PIN does not open it. Nothing was spent." : "That key does not open it. Nothing was spent.");
              return;
            }
            const bear = openBearer(bearerToken(secret));
            if (!bear) return;
            setSealed((list) => list.filter((item) => item.token !== row.token));
            setRows((list) => [{
              bear,
              label: bear.label,
              carrier: "qr",
              href: row.token,
              token: row.token,
              usd: null,
              sol: null,
              signature: row.signature,
              state: "empty",
              holds: "",
              kind: row.kind || "vault",
              face: row.face || 0,
              piece: "single",
              unlock: 0,
              slice: 0,
              parts: 2,
              noteShare: "",
              cardShare: "",
              kept: row.token,
              opening: "",
            }, ...list]);
            void refresh(bear.address);
            });
          }} />
        ))}
        {shares.map((row) => (
          <li key={row.token.slice(0, 24)} className="rounded-[28px] border border-white/10 bg-[#10131c] p-4">
            <p className="font-mono text-[11px] text-[#d7e36a]">Line · one share on {walletName}</p>
            <p className="mt-1 text-sm leading-relaxed text-white/60">Paste a second share. Any two open it. One share cannot spend it. The value stays even if you remove this copy.</p>
            <input value={second} onChange={(event) => setSecond(event.target.value)} placeholder="Pocket or paper share" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => {
                const secret = lineJoin(row.token, second.trim());
                if (!secret) {
                  toast.error("Those two shares do not open it. Nothing was spent.");
                  return;
                }
                const bear = openBearer(bearerToken(secret));
                if (!bear) return;
                setSecond("");
                setRows((list) => [{
                  bear,
                  label: bear.label,
                  carrier: "token",
                  href: row.token,
                  token: row.token,
                  usd: null,
                  sol: null,
                  signature: row.signature,
                  state: "empty",
                  holds: "",
                  kind: row.kind || "ticket",
                  face: row.face || 0,
                  piece: "line",
                  unlock: 0,
                  slice: 0,
                  parts: 2,
                  noteShare: "",
                  cardShare: "",
                  kept: row.token,
                  opening: "",
                }, ...list]);
                void refresh(bear.address);
                toast.success("Open. The key is in memory. This phone still keeps only one share.");
              }} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open with two</button>
              <button type="button" onClick={() => { dropBear(row.token); setShares((list) => list.filter((item) => item.token !== row.token)); toast.message("Removed from this wallet. The value stays if the other shares still exist."); }} className="h-11 rounded-full border border-white/15 px-4 text-sm">Remove the copy</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
