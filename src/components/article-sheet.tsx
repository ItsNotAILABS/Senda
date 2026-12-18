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
  if (line.length < 24) return false;
  if (/^https?:/i.test(line)) return false;
  if (/edgesuite|reference #|access denied|just a moment/i.test(line)) return false;
  return true;
}

function badArt(url: string): boolean {
  return /logo|banner|wordmark|sprite|badge|favicon|1x1|pixel|opengraph-default/i.test(url);
}

function sentences(line: string): string[] {
  const parts = line.split(/(?<=[.!?])\s+(?=[A-Z“"])/).map((part) => part.trim()).filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev && /(?:^|\s)(?:Mr|Ms|Dr|Dec|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|U\.S|Inc|Ltd|Jr|Sr|a\.m|p\.m)\.$/i.test(prev)) {
      out[out.length - 1] = `${prev} ${part}`;
    } else out.push(part);
  }
  return out;
}

function peelTitle(title: string, source: string, line: string): string {
  let text = clean(line);
  const src = clean(source);
  if (src.length > 2 && text.toLowerCase().startsWith(src.toLowerCase())) {
    text = text.slice(src.length).replace(/^[\s:—–\-|·]+/, "").trim();
  }
  const head = clean(title).toLowerCase();
  if (head.length > 12 && text.toLowerCase().startsWith(head)) {
    text = text.slice(clean(title).length).replace(/^[\s:—–\-|·]+/, "").trim();
  }
  return text;
}

function prose(line: string): string[] {
  const parts = sentences(line);
  if (parts.length < 2 && line.length < 220) return [line];
  const rows: string[] = [];
  let buf = "";
  for (const sentence of parts.length ? parts : [line]) {
    if (buf && buf.length + sentence.length > 420) {
      rows.push(buf);
      buf = sentence;
    } else buf = buf ? `${buf} ${sentence}` : sentence;
  }
  if (buf) rows.push(buf);
  return rows.length ? rows : [line];
}

function bodyOf(title: string, source: string, lines: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of lines) {
    for (const line of prose(peelTitle(title, source, raw))) {
      if (!readable(line)) continue;
      const key = line.toLowerCase().slice(0, 160);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(line);
    }
  }
  return out;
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
      if (next?.title) setRow({ title: next.title, source: next.source || "", url: next.url || "", blurb: next.blurb, image: next.image });
    };
    window.addEventListener("senda-article", fn);
    return () => window.removeEventListener("senda-article", fn);
  }, []);
  if (!row || typeof document === "undefined") return null;
  return createPortal(<ArticleSheet row={row} onClose={() => setRow(null)} />, document.body);
}

function ArticleSheet({ row, onClose }: { row: ArticleOpen; onClose: () => void }) {
  const opening = clean(row.blurb || "");
  const firstArt = row.image && !badArt(row.image) ? row.image : "";
  const [lines, setLines] = useState<string[]>(opening ? [opening] : []);
  const [image, setImage] = useState(firstArt);
  const [showImage, setShowImage] = useState(Boolean(firstArt));
  const [note, setNote] = useState(opening ? "" : "Reading the piece…");
  useEffect(() => {
    let live = true;
    const start = clean(row.blurb || "");
    const art = row.image && !badArt(row.image) ? row.image : "";
    setLines(start ? [start] : []);
    setImage(art);
    setShowImage(Boolean(art));
    setNote(start ? "" : "Reading the piece…");
    if (!row.url) return;
    readArticle({ data: { url: row.url, hint: row.blurb || "", title: row.title } })
      .then((body) => {
        if (!live) return;
        if (body.paragraphs.length) {
          const next = body.paragraphs.map(clean).filter((line) => line.length > 24);
          const use = next.length ? next : body.paragraphs.map(clean).filter(Boolean);
          if (use.length) setLines(use);
        }
        if (body.image && !badArt(body.image) && !art) {
          setImage(body.image);
          setShowImage(true);
        }
        setNote(body.paragraphs.length ? "" : "The publisher sent a headline and no piece.");
      })
      .catch(() => {
        if (!live) return;
        const kept = clean(row.blurb || "");
        if (kept) setLines([kept]);
        setNote(kept.length >= 280 ? "" : "The publisher did not send the rest of this piece.");
      });
    return () => {
      live = false;
    };
  }, [row.url, row.blurb, row.image]);
  return (
    <div className="fixed inset-0 z-[120] flex bg-[#101210] text-[#e7e2d6] lg:items-center lg:justify-center lg:bg-black/70 lg:p-8" role="dialog" aria-label={row.title}>
      <article className="flex h-full w-full flex-col lg:h-[min(88dvh,820px)] lg:max-w-3xl lg:overflow-hidden lg:rounded-[28px] lg:border lg:border-white/10 lg:bg-[#101210]">
        <div className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">{row.source}</p>
          <button type="button" onClick={onClose} className="min-h-11 rounded-full px-3 text-sm text-white/70">Close</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))]">
          {image && showImage ? (
            <img
              src={image}
              alt=""
              className="mb-5 h-56 w-full rounded-[22px] object-cover"
              onError={() => setShowImage(false)}
              onLoad={(event) => {
                const img = event.currentTarget;
                const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
                if (img.naturalHeight < 180 || ratio > 2.1) setShowImage(false);
              }}
            />
          ) : null}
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
