import { Link } from "@tanstack/react-router";
import { LineGlance, MarkFace } from "@/components/holding-cards";
import type { HoldMove } from "@/lib/hold-tape";
import type { TokenMark } from "@/lib/token-mark";

export type SheetHold = {
  mint: string;
  symbol: string;
  name?: string;
  qty: number;
  value: number;
  price: number;
};

function money(n: number): string {
  if (!(n > 0)) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 1 ? 4 : 2 });
}

function pct(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

/** The card behind a holdings chip. The market on it is the one already loaded. */
export function HoldingSheet({
  row,
  move,
  mark,
  onClose,
}: {
  row: SheetHold;
  move?: HoldMove;
  mark?: TokenMark;
  onClose: () => void;
}) {
  const px = row.price > 0 ? row.price : move?.price || (row.qty > 0 && row.value > 0 ? row.value / row.qty : 0);
  const value = row.value > 0 ? row.value : px > 0 ? row.qty * px : 0;
  const day = move?.day ?? null;
  const title = mark?.name || row.name || row.symbol;
  const tone = (n: number | null | undefined) => ((n ?? 0) < 0 ? "text-[#ff5d73]" : "text-[#c6f56a]");
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center" onClick={onClose} role="presentation">
      <article
        className="senda-sheet w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-[#10131c] shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${row.symbol} holding`}
      >
        <div className="relative h-28 overflow-hidden bg-[radial-gradient(120%_80%_at_100%_0%,rgba(215,227,106,0.28),transparent_46%),linear-gradient(160deg,#1c2433,#0c0f16)]">
          <div className="absolute top-3 right-3">
            <button type="button" onClick={onClose} className="min-h-9 rounded-full bg-black/40 px-3 text-xs font-semibold">
              Close
            </button>
          </div>
          <div className="absolute bottom-3 left-4 flex items-center gap-3">
            <span className="senda-deal-hit grid size-12 place-items-center rounded-full bg-black/30">
              <MarkFace icon={mark?.icon} symbol={row.symbol} mint={row.mint} size={44} />
            </span>
            <span>
              <span className="block text-lg font-semibold tracking-tight">{row.symbol}</span>
              <span className="block max-w-[220px] truncate text-xs text-white/55">{title}</span>
            </span>
          </div>
        </div>
        <div className="px-4 py-4">
          <div className="flex items-end justify-between gap-3">
            <p className="font-mono text-3xl tabular-nums tracking-tight">{money(px)}</p>
            <p className={`font-mono text-sm tabular-nums ${tone(day)}`}>{pct(day)}</p>
          </div>
          <p className="mt-1 font-mono text-xs text-white/45">
            {row.qty.toLocaleString("en-US", { maximumFractionDigits: 6 })} · {money(value)}
            {day != null && value > 0 ? ` · ${((value * day) / 100) >= 0 ? "+" : "−"}${Math.abs((value * day) / 100).toFixed(2)} today` : ""}
          </p>
          {mark?.line && mark.line.length > 1 ? <LineGlance points={mark.line} down={(day ?? 0) < 0} /> : <p className="mt-3 text-[11px] text-white/35">No hourly print on this name yet.</p>}
          <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
            <span className="rounded-xl glass px-2 py-2">
              <span className="block text-white/35">Hour</span>
              <span className={tone(move?.hour)}>{pct(move?.hour)}</span>
            </span>
            <span className="rounded-xl glass px-2 py-2">
              <span className="block text-white/35">Day</span>
              <span className={tone(day)}>{pct(day)}</span>
            </span>
            <span className="rounded-xl glass px-2 py-2">
              <span className="block text-white/35">Week</span>
              <span className={tone(move?.week)}>{pct(move?.week)}</span>
            </span>
          </div>
          <p className="mt-3 text-[11px] text-white/40">
            {mark?.poolVol ? `24h ${mark.poolDex || "pool"} ${money(mark.poolVol)}` : mark?.vol24 ? `24h ${money(mark.vol24)}` : "The tape has this holding. It does not have a 24h volume yet."}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link to="/invest" search={{ desk: "tape", find: row.mint }} className="grid min-h-12 place-items-center rounded-full bg-[#2962ff] text-sm font-semibold text-white">
              Buy on the terminal
            </Link>
            <Link to="/invest" search={{ desk: "tape", find: row.mint }} className="grid min-h-12 place-items-center rounded-full bg-[#f23645] text-sm font-semibold text-white">
              Sell on the terminal
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}
