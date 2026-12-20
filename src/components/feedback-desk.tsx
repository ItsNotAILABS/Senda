import { useEffect, useState } from "react";
import { toast } from "sonner";
import { fileNote, listNotes } from "@/lib/feedback-fns";
import { RELEASE } from "@/lib/release";
import { useWalletCtx } from "@/lib/wallet-context";

type Note = { id: string; at: string; body: string; shot: string; reply: string; wallet: string };

function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 720 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("This picture could not be read."));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.62));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This picture could not be read."));
    };
    img.src = url;
  });
}

export function FeedbackDesk() {
  const wallet = useWalletCtx();
  const owner = wallet.w.links[0]?.address ?? "";
  const [text, setText] = useState("");
  const [shot, setShot] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Note[]>([]);

  useEffect(() => {
    let live = true;
    listNotes()
      .then((next) => live && setRows(next))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function send() {
    const body = text.trim();
    if (body.length < 2 || busy) return;
    setBusy(true);
    try {
      const filed = await fileNote({
        data: { text: body, shot: shot || undefined, wallet: owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}` : "" },
      });
      setRows((cur) => [{ id: filed.id, at: new Date().toISOString(), body, shot, reply: filed.reply, wallet: owner ? `${owner.slice(0, 4)}…${owner.slice(-4)}` : "" }, ...cur]);
      setText("");
      setShot("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The note was not saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="glass-sheet rounded-[28px] p-4">
        <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Senda {RELEASE}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">Feedback</h2>
        <p className="mt-1 text-sm text-white/50">A line, and a picture if the screen is the point. The reply stays on this page. Your own notes are a different tab.</p>
        <textarea value={text} onChange={(event) => setText(event.target.value.slice(0, 2000))} rows={4} placeholder="What broke, or what you wanted." className="mt-3 w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-3 py-3 text-sm outline-none" />
        <div className="mt-2 flex items-center gap-2">
          <label className="min-h-11 cursor-pointer rounded-full border border-white/10 px-4 py-2 text-sm">
            {shot ? "Picture attached" : "Add a picture"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                void shrink(file)
                  .then((url) => {
                    if (url.length > 180_000) {
                      toast.error("That picture is still too large.");
                      return;
                    }
                    setShot(url);
                  })
                  .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "This picture could not be read."));
              }}
            />
          </label>
          {shot ? <button type="button" onClick={() => setShot("")} className="text-xs text-white/40">Remove</button> : null}
        </div>
        {shot ? <img src={shot} alt="" className="mt-3 max-h-40 rounded-2xl" /> : null}
        <button type="button" disabled={busy || text.trim().length < 2} onClick={() => void send()} className="gloss-yellow mt-3 min-h-12 w-full rounded-full text-sm font-semibold disabled:opacity-40">
          {busy ? "Reading it" : "Send"}
        </button>
      </div>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.id} className="glass-sheet rounded-[28px] p-4">
            <p className="text-[11px] text-white/35">{row.wallet || "This desk"} · {new Date(row.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            <p className="mt-2 text-sm leading-snug">{row.body}</p>
            {row.shot ? <img src={row.shot} alt="" className="mt-3 max-h-48 rounded-2xl" /> : null}
            <div className="mt-3 rounded-2xl border border-[#d6ff4a]/30 bg-[#d6ff4a]/10 px-3 py-2 text-sm leading-snug">{row.reply}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}
