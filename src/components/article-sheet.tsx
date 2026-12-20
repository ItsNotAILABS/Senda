import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { readArticle } from "@/lib/article-read";

export type ArticleOpen = { title: string; source: string; url: string; blurb?: string; image?: string };

function clean(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function readable(line: string): boolean {
  if (line.length < 40) return false;
  if (/^https?:/i.test(line)) return false;
  if (/edgesuite|reference #|access denied|just a moment/i.test(line)) return false;
  return true;
}

export function openArticle(row: ArticleOpen) {
  window.dispatchEvent(new CustomEvent("senda-article", { detail: row }));
}

/** The piece stays in Senda. A headline does not open another site. */
export function ArticleHost() {
  const [row, setRow] = useState<ArticleOpen | null>(null);
  useEffect(() => {
    const fn = (ev: Event) => {
      const next = (ev as CustomEvent<ArticleOpen>).detail;
      if (next?.title && next.url) setRow(next);
    };
    window.addEventListener("senda-article", fn);
    return () => window.removeEventListener("senda-article", fn);
  }, []);
  if (!row || typeof document === "undefined") return null;
  return createPortal(<ArticleSheet row={row} onClose={() => setRow(null)} />, document.body);
}

function ArticleSheet({ row, onClose }: { row: ArticleOpen; onClose: () => void }) {
  const opening = clean(row.blurb || "");
  const [lines, setLines] = useState<string[]>(opening ? [opening] : []);
  const [image, setImage] = useState(row.image || "");
  const [note, setNote] = useState(opening ? "" : "Reading the piece…");
  useEffect(() => {
    let live = true;
    const start = clean(row.blurb || "");
    setLines(start ? [start] : []);
    setImage(row.image || "");
    setNote(start ? "" : "Reading the piece…");
    readArticle({ data: { url: row.url, hint: row.blurb || "" } })
      .then((body) => {
        if (!live) return;
        if (body.paragraphs.length) {
          const next = body.paragraphs.map(clean).filter(readable);
          const got = next.reduce((sum, line) => sum + line.length, 0);
          const had = (start ? [start] : []).reduce((sum, line) => sum + line.length, 0);
          if (got >= had) setLines(next);
        }
        if (body.image && !row.image) setImage(body.image);
        setNote("");
      })
      .catch(() => {
        if (!live) return;
        const kept = clean(row.blurb || "");
        if (kept) {
          setLines([kept]);
          setNote("");
          return;
        }
        setNote("The publisher did not send the piece.");
      });
    return () => {
      live = false;
    };
  }, [row.url, row.blurb, row.image]);
  return (
    <div className="fixed inset-0 z-[85] flex bg-[#101210] text-[#e7e2d6]" role="dialog" aria-label={row.title}>
      <article className="flex h-full w-full flex-col lg:ml-auto lg:max-w-2xl lg:border-l lg:border-white/10">
        <div className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">{row.source}</p>
          <button type="button" onClick={onClose} className="min-h-11 rounded-full px-3 text-sm text-white/70">Close</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {image ? <img src={image} alt="" className="mb-5 h-56 w-full rounded-2xl object-cover" /> : null}
          <h2 className="text-[1.85rem] leading-tight tracking-tight text-white">{row.title}</h2>
          {note ? <p className="mt-4 text-sm text-white/45">{note}</p> : null}
          <div className="mt-5 space-y-5">
            {lines.map((line) => (
              <p key={line.slice(0, 80)} className="text-[17px] leading-8 text-[#e7e2d6]/90">{line}</p>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}
