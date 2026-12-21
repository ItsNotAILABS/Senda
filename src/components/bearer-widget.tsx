import { useState } from "react";
import { toast } from "sonner";
import { PayQr } from "@/components/pay-qr";
import { TicketShare, type TicketKind } from "@/components/ticket-share";

export type BearerCard = {
  address: string;
  label: string;
  carrier: "qr" | "link" | "token";
  href: string;
  token: string;
  usd: number | null;
  sol: number | null;
  holds?: string;
  signature: string;
  state: "empty" | "checking" | "funded" | "claimed";
};

const STEPS = ["Made", "Fund", "Claim", "Done"] as const;

function stepOf(row: BearerCard): number {
  if (row.state === "claimed") return 3;
  if (row.state === "funded" && row.usd === 0) return 3;
  if (row.state === "funded") return 2;
  if (row.state === "checking" || row.signature) return 1;
  return 0;
}

async function hand(href: string, token: string, carrier: BearerCard["carrier"]) {
  const payload = carrier === "token"
    ? { title: "Senda bearer", text: token }
    : { title: "Senda bearer", text: "Tap to open it.", url: href };
  if (navigator.share) {
    try {
      await navigator.share(payload);
      return;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
  }
  await navigator.clipboard.writeText(carrier === "token" ? token : href);
  toast.success(carrier === "token" ? "Token copied." : "Link copied.");
}

/** One bearer. QR, link, and token are three ways to hand the same key. */
export function BearerWidget({
  row,
  busy,
  onFund,
  onRedeem,
  onRead,
  onDestroy,
  onBurn,
  onPay,
  fundLabel,
  linkLabel,
  secretLabel,
  kind = "ticket",
  piece = "single",
  unlock = 0,
  parts = 2,
}: {
  row: BearerCard;
  busy: boolean;
  onFund: () => void;
  onRedeem: () => void;
  onRead: () => void;
  onDestroy: () => void;
  onBurn: () => void;
  onPay?: (usd: number, to: string) => void;
  fundLabel?: string;
  linkLabel?: string;
  secretLabel?: string;
  kind?: TicketKind;
  piece?: "single" | "twin";
  unlock?: number;
  parts?: number;
}) {
  const [up, setUp] = useState(false);
  const [face, setFace] = useState(false);
  const [part, setPart] = useState("");
  const [payTo, setPayTo] = useState("");
  const step = stepOf(row);
  const claim = Boolean((row.usd && row.usd > 0) || row.holds);
  const name = row.carrier === "qr" ? "QR" : row.carrier === "link" ? "Link" : "Token";
  return (
    <article id="bearer-live" className={`overflow-hidden rounded-[28px] border border-white/10 bg-[#07080c] ${claim ? "senda-claim" : ""}`}>
      {up ? (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black px-6 text-center text-white">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">Hold this up</p>
            <div className="mt-4 flex justify-center">
              <PayQr value={row.href} className="h-[min(78vw,420px)] w-[min(78vw,420px)]" />
            </div>
            <p className="mt-4 text-sm text-white/55">Scan</p>
            <button type="button" onClick={() => setUp(false)} className="mt-5 h-12 rounded-full bg-white px-6 text-sm font-semibold text-black">Done</button>
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-4 gap-1 bg-white/5 p-1">
        {STEPS.map((label, index) => (
          <div key={label} className={`rounded-full px-2 py-1 text-center text-[10px] font-semibold ${index <= step ? "bg-[#d7e36a] text-black" : "text-white/35"}`}>
            {label}
          </div>
        ))}
      </div>
      <div className="relative h-1 bg-white/10">
        <div className="senda-fill h-full bg-[#d7e36a]" style={{ width: `${((step + 1) / 4) * 100}%` }} />
      </div>
      <div className="flex items-end justify-between gap-3 px-4 pt-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">{name}</p>
          <h3 className="mt-1 text-lg font-semibold tracking-tight">{row.label || "Bearer"}</h3>
          <p className="mt-1 font-mono text-4xl tabular-nums">{row.holds || (row.usd == null ? "—" : `$${row.usd.toFixed(2)}`)}</p>
          {row.state === "claimed" ? <p className="mt-1 text-xs text-[#d7e36a]">Claimed. It left this code. The record stays on this wallet.</p> : null}
        </div>
        <div className="rounded-2xl bg-[#d7e36a] px-3 py-2 text-right text-black">
          <p className="font-mono text-sm font-semibold">+ {row.sol == null ? "—" : row.sol.toFixed(4)}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em]">SOL</p>
        </div>
      </div>
      {row.carrier === "qr" ? (
        <div className="px-4 pb-4">
          <div className="flex justify-center rounded-[28px] border border-white/10 bg-black py-6">
            <PayQr value={row.href} className="h-[240px] w-[240px]" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setUp(true)} className="h-12 rounded-full bg-[#d7e36a] text-sm font-semibold text-black">Hold it up</button>
            <button type="button" onClick={() => void hand(row.href, row.token, "link")} className="h-12 rounded-full border border-white/15 text-sm font-semibold">Share the link</button>
          </div>
        </div>
      ) : null}
      {row.carrier === "link" ? (
        <div className="px-4 pb-4">
          <a href={row.href} className="block rounded-[28px] border border-white/10 bg-[#10131c] p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Tap the full link</p>
            <p className="mt-2 break-all font-mono text-sm leading-relaxed text-white">{row.href}</p>
          </a>
          <button type="button" onClick={() => void hand(row.href, row.token, "link")} className="mt-3 h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black">Share the link</button>
        </div>
      ) : null}
      {row.carrier === "token" ? (
        <div className="px-4 pb-4">
          <textarea readOnly value={row.token} aria-label="Bearer token" className="h-28 w-full resize-none rounded-[28px] border border-white/10 bg-[#10131c] p-4 font-mono text-xs leading-relaxed text-white outline-none" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => void hand(row.href, row.token, "token")} className="h-12 rounded-full bg-[#d7e36a] text-sm font-semibold text-black">Copy the token</button>
            <a href={row.href} className="grid h-12 place-items-center rounded-full border border-white/15 text-sm font-semibold">Open the claim</a>
          </div>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2 border-t border-white/10 p-3">
        <button type="button" disabled={busy} onClick={onFund} className="h-11 rounded-full bg-[#d6ff4a] px-3 text-sm font-semibold text-[#101210] disabled:opacity-40">{fundLabel || (claim ? "Put more in" : "Fund")}</button>
        <button type="button" disabled={busy} onClick={() => void hand(row.href, row.token, row.carrier === "token" ? "token" : "link")} className="h-11 rounded-full border border-white/15 px-3 text-sm font-semibold">Send to a phone</button>
        <button type="button" disabled={busy} onClick={() => void navigator.clipboard.writeText(row.href).then(() => toast.success("Copied."))} className="h-11 rounded-full border border-white/15 px-3 text-sm">{linkLabel || "Copy claim link"}</button>
        <button type="button" disabled={busy} onClick={() => void navigator.clipboard.writeText(row.token).then(() => toast.success(row.token.startsWith("vl1.") || row.token.startsWith("vt1.") || row.token.startsWith("w1.") || row.token.startsWith("p1.") || row.token.startsWith("r1.") ? "Copied. This is not the spending key." : "Copied. Whoever holds this holds the value."))} className="h-11 rounded-full border border-white/15 px-3 text-sm">{secretLabel || "Copy secret"}</button>
        <button type="button" disabled={busy || !claim} onClick={onRedeem} className="h-11 rounded-full bg-[#c6a36a] px-3 text-sm font-semibold text-[#101210] disabled:opacity-40">Take it out</button>
        {onPay && claim ? (
          <div className="col-span-2 grid gap-2">
            <input value={part} onChange={(event) => setPart(event.target.value)} inputMode="decimal" aria-label="Pay part" placeholder="Amount that leaves" className="h-11 rounded-2xl border border-white/10 bg-black/40 px-3 font-mono text-sm outline-none" />
            <input value={payTo} onChange={(event) => setPayTo(event.target.value)} aria-label="Pay to" placeholder="Solana address" className="h-11 rounded-2xl border border-white/10 bg-black/40 px-3 font-mono text-sm outline-none" />
            <button type="button" disabled={busy} onClick={() => onPay(Number(part), payTo.trim())} className="h-11 rounded-full bg-white px-3 text-sm font-semibold text-black disabled:opacity-40">Pay part. The rest stays.</button>
          </div>
        ) : null}
        <button type="button" disabled={busy} onClick={onRead} className="h-11 rounded-full border border-white/15 px-3 text-sm">Read the address</button>
        <button type="button" disabled={busy} onClick={() => setFace(true)} className="col-span-2 h-11 rounded-full border border-[#d6ff4a]/50 px-3 text-sm font-semibold text-[#d6ff4a]">Share the face</button>
        <button type="button" disabled={busy} onClick={onDestroy} className="col-span-2 h-11 rounded-full border border-white/15 px-3 text-sm">Remove from this wallet</button>
        <button type="button" disabled={busy || !claim} onClick={onBurn} className="col-span-2 h-11 rounded-full border border-red-400/40 px-3 text-sm text-red-200 disabled:opacity-40">{claim ? "Destroy the value" : "Nothing to destroy"}</button>
      </div>
      {face ? <TicketShare face={{ kind, piece, usd: row.usd ?? 0, code: row.address, memo: row.label, unlock, parts, claim: row.href.includes("/c/") ? row.href : undefined }} onClose={() => setFace(false)} /> : null}
      <p className="px-4 pb-3 text-[11px] leading-snug text-[#c6a36a]">{row.token.startsWith("w1.") || row.token.startsWith("p1.") || row.token.startsWith("r1.") ? "This is one share. It cannot spend the code. Any two shares open it. Removing it from this wallet does not destroy the value." : "Whoever holds this link, QR, or secret holds the value. There is no undo."}</p>
      <p className="px-4 pb-3 break-all font-mono text-[11px] text-white/35">{row.address}{row.signature ? ` · ${row.signature}` : ""}</p>
    </article>
  );
}