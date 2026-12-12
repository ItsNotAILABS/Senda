import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { readArticle } from "@/lib/article-read";

export type ArticleOpen = { title: string; source: string; url: string; blurb?: string };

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
  const [lines, setLines] = useState<string[]>(row.blurb ? [row.blurb] : []);
  const [note, setNote] = useState(row.blurb ? "" : "Reading the piece…");
  useEffect(() => {
    let live = true;
    setLines(row.blurb ? [row.blurb] : []);
    setNote(row.blurb ? "" : "Reading the piece…");
    readArticle({ data: { url: row.url } })
      .then((body) => {
        if (!live) return;
        if (body.paragraphs.length) setLines(body.paragraphs);
        setNote("");
      })
      .catch((err) => {
        if (!live) return;
        setNote(err instanceof Error ? err.message : "The piece did not come back.");
      });
    return () => {
      live = false;
    };
  }, [row.url, row.blurb]);
  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/70 pt-[max(5.5rem,env(safe-area-inset-top))] lg:items-stretch lg:justify-end lg:pt-0" role="dialog" aria-label={row.title}>
      <button type="button" className="absolute inset-0" aria-label="Close" onClick={onClose} />
      <article className="article-up glass-sheet relative flex max-h-[min(78vh,calc(100dvh-6.5rem))] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] bg-[#101210] lg:article-side lg:h-full lg:max-h-none lg:max-w-none lg:w-[min(32rem,100%)] lg:rounded-none">
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">{row.source}</p>
          <button type="button" onClick={onClose} className="min-h-9 rounded-full px-3 text-sm text-white/60">Close</button>
        </div>
        <div className="overflow-y-auto px-4 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <h2 className="text-2xl leading-tight tracking-tight">{row.title}</h2>
          {note ? <p className="mt-3 text-sm text-white/45">{note}</p> : null}
          <div className="mt-4 space-y-3">
            {lines.map((line) => (
              <p key={line.slice(0, 48)} className="text-[15px] leading-relaxed text-white/80">{line}</p>
            ))}
          </div>
        </div>
      </article>
    </div>
  );
}
