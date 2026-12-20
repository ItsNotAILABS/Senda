import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { encodeGif } from "@/lib/share-gif";

type Bar = { open: number; high: number; low: number; close: number; volume?: number };

function money(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toPrecision(4);
}

function paintFrame(
  ctx: CanvasRenderingContext2D,
  frame: number,
  total: number,
  input: { symbol: string; price: string; change: string; up: boolean; bars: Bar[]; logo: HTMLImageElement | null },
) {
  const w = 640;
  const h = 360;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#07080c";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#2a2e39";
  ctx.lineWidth = 1;
  for (let x = 40; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 70);
    ctx.lineTo(x, 300);
    ctx.stroke();
  }
  const shown = Math.max(2, Math.round((input.bars.length * (frame + 1)) / total));
  const slice = input.bars.slice(-shown);
  const hi = Math.max(...slice.map((b) => b.high));
  const lo = Math.min(...slice.map((b) => b.low));
  const span = hi - lo || 1;
  slice.forEach((bar, i) => {
    const x = 36 + (i * (420 - 36)) / Math.max(1, input.bars.length - 1);
    const y = (v: number) => 290 - ((v - lo) / span) * 200;
    ctx.strokeStyle = bar.close >= bar.open ? "#26a69a" : "#ef5350";
    ctx.beginPath();
    ctx.moveTo(x, y(bar.high));
    ctx.lineTo(x, y(bar.low));
    ctx.stroke();
    const top = y(Math.max(bar.open, bar.close));
    const bot = y(Math.min(bar.open, bar.close));
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillRect(x - 2, top, 4, Math.max(1, bot - top));
  });
  ctx.save();
  ctx.translate(560, 150);
  ctx.rotate((frame / total) * Math.PI * 2);
  ctx.beginPath();
  ctx.arc(0, 0, 36, 0, Math.PI * 2);
  ctx.strokeStyle = "#d6ff4a";
  ctx.lineWidth = 2;
  ctx.stroke();
  if (input.logo) ctx.drawImage(input.logo, -22, -22, 44, 44);
  else {
    ctx.fillStyle = "#d6ff4a";
    ctx.font = "700 18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(input.symbol.slice(0, 4), 0, 0);
  }
  ctx.restore();
  ctx.fillStyle = "#6f768a";
  ctx.font = "600 12px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SENDA", 28, 36);
  ctx.fillStyle = "#f5f7fb";
  ctx.font = "700 28px sans-serif";
  ctx.fillText(input.symbol, 28, 64);
  ctx.font = "700 36px sans-serif";
  ctx.fillText(`$${input.price}`, 28, 330);
  ctx.fillStyle = input.up ? "#d6ff4a" : "#ff5d73";
  ctx.font = "600 18px sans-serif";
  ctx.fillText(input.change, 250, 330);
}

async function buildGif(input: { symbol: string; price: string; change: string; up: boolean; bars: Bar[]; logo: HTMLImageElement | null }): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser cannot draw the GIF.");
  const total = 12;
  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < total; i += 1) {
    paintFrame(ctx, i, total, input);
    frames.push(new Uint8ClampedArray(ctx.getImageData(0, 0, 640, 360).data));
  }
  const bytes = encodeGif(frames, 640, 360, 10);
  return new Blob([bytes], { type: "image/gif" });
}

export function PrintShare({
  shot,
  symbol,
  mint,
  price,
  bars,
  span,
  onClose,
}: {
  shot: string;
  symbol: string;
  mint: string;
  price: number;
  bars: Bar[];
  span: string;
  onClose: () => void;
}) {
  const [icon, setIcon] = useState("");
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const first = bars[0]?.open || price;
  const last = bars.length ? bars[bars.length - 1].close : price;
  const high = bars.reduce((m, b) => Math.max(m, b.high), 0);
  const low = bars.reduce((m, b) => (m === 0 ? b.low : Math.min(m, b.low)), 0);
  const vol = bars.reduce((s, b) => s + (b.volume || 0), 0);
  const change = first > 0 ? ((last - first) / first) * 100 : 0;
  const up = change >= 0;
  const back = typeof window !== "undefined" ? window.location.href.split("#")[0] : "";
  const line = `${symbol} $${money(last)} ${up ? "+" : ""}${change.toFixed(2)}% · ${span} on Senda`;
  const spark = useMemo(() => {
    const slice = bars.slice(-48);
    if (slice.length < 2) return "";
    const hi = Math.max(...slice.map((b) => b.high));
    const lo = Math.min(...slice.map((b) => b.low));
    const spanPx = hi - lo || 1;
    return slice
      .map((b, i) => {
        const x = (i / (slice.length - 1)) * 220;
        const y = 48 - ((b.close - lo) / spanPx) * 40;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }, [bars]);

  useEffect(() => {
    if (!mint) return;
    let live = true;
    void fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`)
      .then((r) => r.json())
      .then((rows: { icon?: string; id?: string }[]) => {
        const hit = rows.find((row) => row.id === mint) || rows[0];
        if (live && hit?.icon) setIcon(hit.icon);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [mint]);

  useEffect(() => {
    if (!icon) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setLogo(img);
    img.onerror = () => setLogo(null);
    img.src = icon;
  }, [icon]);

  function save(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function gif() {
    setBusy(true);
    try {
      const blob = await buildGif({
        symbol,
        price: money(last),
        change: `${up ? "+" : ""}${change.toFixed(2)}%`,
        up,
        bars: bars.length ? bars : [{ open: last, high: last, low: last, close: last }],
        logo,
      });
      save(`${symbol.toLowerCase()}-senda.gif`, blob);
    } finally {
      setBusy(false);
    }
  }

  function png() {
    const a = document.createElement("a");
    a.href = shot;
    a.download = `${symbol.toLowerCase()}-print.png`;
    a.click();
  }

  function post() {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(line)}&url=${encodeURIComponent(back)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const sheet = (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-[#07080c] text-white">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1.3fr)_360px]">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d6ff4a]">Print</p>
            <button type="button" onClick={onClose} className="h-10 rounded-full border border-white/15 px-4 text-sm">Close</button>
          </div>
          <img src={shot} alt={`${symbol} print`} className="w-full rounded-2xl border border-white/10 bg-black object-contain" />
          <p className="mt-2 text-xs text-white/45">The chart you printed. Saving it does not change the book.</p>
        </div>
        <aside className="space-y-3">
          <article className="overflow-hidden rounded-[28px] border border-white/10 bg-[#10131c] p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-14 place-items-center overflow-hidden rounded-full bg-black">
                {icon ? <img src={icon} alt="" className="senda-spin size-10 rounded-full object-cover" /> : <span className="senda-spin text-sm font-semibold text-[#d6ff4a]">{symbol.slice(0, 3)}</span>}
              </span>
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">{span} · pool</p>
                <h2 className="text-2xl font-semibold">{symbol}</h2>
              </div>
            </div>
            <p className="mt-4 font-mono text-4xl tabular-nums">${money(last)}</p>
            <p className={`mt-1 font-mono text-sm ${up ? "text-[#d6ff4a]" : "text-[#ff5d73]"}`}>{up ? "+" : ""}{change.toFixed(2)}% on this window</p>
            <svg viewBox="0 0 220 52" className="mt-3 h-14 w-full">
              <path d={spark} fill="none" stroke={up ? "#d6ff4a" : "#ff5d73"} strokeWidth="2" className="senda-draw" />
            </svg>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-[11px] text-white/40">Open</dt><dd className="font-mono">{money(first)}</dd></div>
              <div><dt className="text-[11px] text-white/40">Last</dt><dd className="font-mono">{money(last)}</dd></div>
              <div><dt className="text-[11px] text-white/40">High</dt><dd className="font-mono">{money(high)}</dd></div>
              <div><dt className="text-[11px] text-white/40">Low</dt><dd className="font-mono">{money(low)}</dd></div>
              <div className="col-span-2"><dt className="text-[11px] text-white/40">Volume in the window</dt><dd className="font-mono">{vol > 0 ? vol.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "The pool did not send volume."}</dd></div>
            </dl>
          </article>
          <div className="flex flex-col gap-2">
            <button type="button" onClick={post} className="h-11 rounded-full bg-white text-sm font-semibold text-black">Post on X</button>
            <button type="button" disabled={busy} onClick={() => void gif()} className="h-11 rounded-full bg-[#d6ff4a] text-sm font-semibold text-black disabled:opacity-40">{busy ? "Drawing the GIF" : "Save the GIF"}</button>
            <button type="button" onClick={png} className="h-11 rounded-full border border-white/15 text-sm">Save the chart</button>
            <button type="button" onClick={() => void navigator.clipboard.writeText(back)} className="h-11 rounded-full border border-white/15 text-sm">Copy the link back</button>
          </div>
          <p className="text-xs leading-relaxed text-white/45">Post on X writes the price and this page. X will not attach the GIF for you. Save it, then add it to the post. The link opens this desk again.</p>
        </aside>
      </div>
    </div>
  );
  return typeof document === "undefined" ? sheet : createPortal(sheet, document.body);
}
