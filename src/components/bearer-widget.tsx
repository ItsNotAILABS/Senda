import { PayQr } from "@/components/pay-qr";

export type BearerCard = {
  address: string;
  label: string;
  carrier: "qr" | "link" | "token";
  href: string;
  token: string;
  usd: number | null;
  sol: number | null;
  signature: string;
  state: "empty" | "checking" | "funded";
};

const STEPS = ["Made", "Fund", "Claim", "Done"] as const;

function stepOf(row: BearerCard): number {
  if (row.state === "funded" && row.usd === 0) return 3;
  if (row.state === "funded") return 2;
  if (row.state === "checking" || row.signature) return 1;
  return 0;
}

/** One bearer, with the buttons that belong to it. Buy puts USDC in. Sell claims it out. Destroy only forgets an empty code. */
export function BearerWidget({
  row,
  busy,
  onFund,
  onRedeem,
  onRead,
  onDestroy,
}: {
  row: BearerCard;
  busy: boolean;
  onFund: () => void;
  onRedeem: () => void;
  onRead: () => void;
  onDestroy: () => void;
}) {
  const step = stepOf(row);
  const claim = Boolean(row.usd && row.usd > 0);
  const name = row.carrier === "qr" ? "QR" : row.carrier === "link" ? "Link" : "Token";
  return (
    <article className={`overflow-hidden rounded-[28px] border border-white/10 bg-[#07080c] ${claim ? "senda-claim" : ""}`}>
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
      <div className="grid gap-4 p-4 sm:grid-cols-[9rem_1fr]">
        <div className={`grid place-items-center rounded-2xl bg-black ${claim ? "senda-pop" : ""}`}>
          {row.carrier === "qr" ? <PayQr value={row.href} /> : <p className="px-3 text-center font-mono text-[10px] text-white/50">{name}</p>}
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">{claim ? "Ready to claim" : row.state === "checking" ? "Waiting on Solana" : "Empty"}</p>
          <h3 className="mt-1 text-xl font-semibold">{row.label || "Bearer"} · {name}</h3>
          <p className="mt-1 font-mono text-2xl tabular-nums">{row.usd == null ? "—" : `$${row.usd.toFixed(2)}`}</p>
          <p className="font-mono text-xs text-white/45">{row.sol == null ? "—" : `${row.sol.toFixed(4)} SOL for the fee`}</p>
          <p className="mt-2 break-all font-mono text-[11px] text-white/40">{row.address}</p>
          <p className="mt-2 text-sm text-white/55">{claim ? "Claim sends this USDC to the wallet that signs. The code does not keep it." : "Buy is the funding signature. Nothing is inside until that signature confirms on this address."}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
        <button type="button" disabled={busy} onClick={onFund} className="h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">Buy · put USDC in</button>
        <button type="button" disabled={busy || !claim} onClick={onRedeem} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">Sell · claim</button>
        <button type="button" disabled={busy} onClick={onRead} className="h-11 rounded-full border border-white/15 px-4 text-sm">Read the address</button>
        <button type="button" onClick={() => void navigator.clipboard.writeText(row.carrier === "token" ? row.token : row.href)} className="h-11 rounded-full border border-white/15 px-4 text-sm">Copy</button>
        <button type="button" disabled={busy || claim} onClick={onDestroy} className="h-11 rounded-full border border-red-400/40 px-4 text-sm text-red-200 disabled:opacity-40">{claim ? "Claim before destroy" : "Destroy"}</button>
      </div>
      {row.signature ? <p className="px-4 pb-3 break-all font-mono text-[11px] text-white/35">{row.signature}</p> : null}
    </article>
  );
}
