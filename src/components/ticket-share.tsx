import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { createPortal } from "react-dom";
import { toast } from "sonner";

export type TicketKind = "ticket" | "voucher" | "time" | "split";

export type TicketFace = {
  kind: TicketKind;
  piece: "single" | "twin";
  usd: number;
  code: string;
  memo?: string;
  unlock?: number;
  parts?: number;
  claim?: string;
};

const LOOK: Record<TicketKind, { rail: string; label: string; line: string }> = {
  ticket: { rail: "#d6ff4a", label: "Bearer ticket", line: "One claim. Whoever holds it holds the value." },
  voucher: { rail: "#c6a36a", label: "Bearer voucher", line: "Fixed slices. The rest stays on the note." },
  time: { rail: "#3d7cff", label: "Time note", line: "This app waits for the date. The chain does not." },
  split: { rail: "#e7e2d6", label: "Split set", line: "One note, divided across tickets." },
};

export function groupCode(code: string): string {
  return code.replace(/(.{4})/g, "$1 ").trim();
}

function money(n: number): string {
  if (!(n > 0)) return "$0.00";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The code square did not draw."));
    img.src = src;
  });
}

async function paint(face: TicketFace): Promise<string> {
  const tall = Boolean(face.claim);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = tall ? 1680 : 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const look = LOOK[face.kind];
  ctx.fillStyle = "#101210";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = look.rail;
  ctx.fillRect(0, 0, 28, canvas.height);
  ctx.fillStyle = "#c6a36a";
  ctx.font = "600 28px sans-serif";
  ctx.fillText("SENDA", 72, 90);
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 64px sans-serif";
  ctx.fillText(look.label.toUpperCase(), 72, 180);
  ctx.font = "700 120px sans-serif";
  ctx.fillText(money(face.usd), 72, 360);
  ctx.fillStyle = "rgba(231,226,214,0.72)";
  ctx.font = "500 32px sans-serif";
  const line = face.piece === "twin" ? "Twin. The note and the key card are separate." : look.line;
  wrap(ctx, line, 72, 430, 920, 44);
  if (face.memo) {
    ctx.fillStyle = "#d6ff4a";
    ctx.font = "500 28px sans-serif";
    wrap(ctx, face.memo.slice(0, 80), 72, 560, 920, 40);
  }
  if (face.kind === "time" && face.unlock) {
    ctx.fillStyle = "#3d7cff";
    ctx.font = "600 28px sans-serif";
    ctx.fillText(new Date(face.unlock).toLocaleString(), 72, 680);
  }
  if (face.kind === "split") {
    ctx.fillStyle = "#e7e2d6";
    ctx.font = "600 28px sans-serif";
    ctx.fillText(`${Math.max(2, face.parts || 2)} pieces`, 72, 680);
  }
  ctx.strokeStyle = "rgba(198,163,106,0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(72, 760, 936, 220);
  ctx.fillStyle = "#c6a36a";
  ctx.font = "600 22px sans-serif";
  ctx.fillText("PUBLIC CODE", 104, 810);
  ctx.fillStyle = "#e7e2d6";
  ctx.font = "500 32px sans-serif";
  wrap(ctx, groupCode(face.code), 104, 870, 880, 42);
  if (face.claim) {
    const square = await QRCode.toDataURL(face.claim, { margin: 1, width: 420, errorCorrectionLevel: "M", color: { dark: "#101210", light: "#ffffff" } });
    const img = await loadImage(square);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(72, 1040, 460, 460);
    ctx.drawImage(img, 88, 1056, 428, 428);
    ctx.fillStyle = "#d6ff4a";
    ctx.font = "600 22px sans-serif";
    ctx.fillText("DROP THIS IMAGE IN RECLAIM", 560, 1080);
    ctx.fillStyle = "#e7e2d6";
    ctx.font = "500 22px sans-serif";
    wrap(ctx, face.claim, 560, 1130, 460, 30);
  }
  return canvas.toDataURL("image/png");
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, line: number) {
  const words = text.split(" ");
  let row = "";
  let yy = y;
  for (const word of words) {
    const next = row ? `${row} ${word}` : word;
    if (ctx.measureText(next).width > max) {
      ctx.fillText(row, x, yy);
      row = word;
      yy += line;
    } else row = next;
  }
  if (row) ctx.fillText(row, x, yy);
}

export function TicketFaceCard({ face }: { face: TicketFace }) {
  const look = LOOK[face.kind];
  return (
    <article className="overflow-hidden rounded-[28px] border border-white/10 bg-[#101210] text-[#e7e2d6]" style={{ boxShadow: `inset 8px 0 0 ${look.rail}` }}>
      <div className="px-5 py-5">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#c6a36a]">Senda</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">{look.label}</h2>
        <p className="mt-3 font-mono text-5xl text-white">{money(face.usd)}</p>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/60">{face.piece === "twin" ? "Twin. Neither piece spends alone. This face does not carry the key." : look.line}</p>
        {face.memo ? <p className="mt-3 text-sm text-[#d6ff4a]">{face.memo}</p> : null}
        {face.kind === "time" && face.unlock ? <p className="mt-2 font-mono text-sm text-[#3d7cff]">{new Date(face.unlock).toLocaleString()}</p> : null}
        {face.kind === "split" ? <p className="mt-2 text-sm text-white/70">{Math.max(2, face.parts || 2)} pieces</p> : null}
        <div className="mt-5 rounded-2xl border border-[#c6a36a]/40 px-3 py-3">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#c6a36a]">Public code</p>
          <p className="mt-1 break-all font-mono text-sm leading-relaxed">{groupCode(face.code)}</p>
        </div>
      </div>
    </article>
  );
}

export function TicketShare({ face, onClose }: { face: TicketFace; onClose: () => void }) {
  const [shot, setShot] = useState("");
  useEffect(() => {
    let live = true;
    void paint(face).then((shot) => {
      if (live) setShot(shot);
    });
    return () => {
      live = false;
    };
  }, [face]);
  const preview = face.claim || (typeof window !== "undefined" ? `${window.location.origin}/t/${face.code}` : "");
  const line = `${LOOK[face.kind].label} · ${money(face.usd)} on Senda`;

  async function hand() {
    try {
      const blob = await (await fetch(shot)).blob();
      const file = new File([blob], "senda-ticket.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: line, text: face.claim ? `${line}. The link on the image is the claim.` : `${line}. The face is public. The claim is a different link.`, url: preview });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    await navigator.clipboard.writeText(preview);
    toast.success("Face link copied. The key is not in it.");
  }

  function save() {
    const a = document.createElement("a");
    a.href = shot;
    a.download = "senda-ticket.png";
    a.click();
  }

  const sheet = (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-[#101210] text-[#e7e2d6]">
      <div className="mx-auto grid max-w-5xl gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d6ff4a]">Ticket face</p>
            <button type="button" onClick={onClose} className="h-10 rounded-full border border-white/15 px-4 text-sm">Close</button>
          </div>
          {shot ? <img src={shot} alt="" className="w-full max-w-md rounded-[28px] border border-white/10" /> : <TicketFaceCard face={face} />}
        </div>
        <aside className="space-y-3">
          <TicketFaceCard face={face} />
          <button type="button" onClick={() => void hand()} className="h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#101210]">Share the face</button>
          <button type="button" onClick={save} className="h-11 w-full rounded-full bg-white text-sm font-semibold text-black">Save the image</button>
          <button type="button" onClick={() => void navigator.clipboard.writeText(preview).then(() => toast.success("Face link copied."))} className="h-11 w-full rounded-full border border-white/15 text-sm">Copy the face link</button>
          <button
            type="button"
            onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(line)}&url=${encodeURIComponent(preview)}`, "_blank", "noopener,noreferrer")}
            className="h-11 w-full rounded-full border border-white/15 text-sm"
          >
            Post the face
          </button>
          <p className="text-xs leading-relaxed text-white/40">This card is the public face. The claim link and the secret are not on it. Post the face. Hand the claim separately.</p>
        </aside>
      </div>
    </div>
  );
  return typeof document === "undefined" ? sheet : createPortal(sheet, document.body);
}
