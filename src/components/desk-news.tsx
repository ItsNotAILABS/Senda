import { useEffect, useState } from "react";
import { openArticle } from "@/components/article-sheet";
import { loadHeadlines } from "@/lib/headlines";

function ago(at: string) {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return "";
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

type DeskHeadline = { id: string; title: string; body: string; source: string; url: string; image?: string; at: string };

export function DeskNews({ limit = 18, flush = false }: { limit?: number; flush?: boolean }) {
  const [rows, setRows] = useState<DeskHeadline[] | null>(null);

  useEffect(() => {
    let live = true;
    loadHeadlines()
      .then((list) => {
        if (!live) return;
        setRows(
          list.map((row) => ({
            id: row.url || row.title,
            title: row.title,
            body: row.blurb || "",
            source: row.source,
            url: row.url,
            image: row.image || undefined,
            at: row.at ? new Date(row.at).toISOString() : "",
          })),
        );
      })
      .catch(() => live && setRows([]));
    return () => {
      live = false;
    };
  }, []);

  const shown = (rows ?? []).slice(0, limit);

  return (
    <section className={flush ? "py-3" : "px-3 py-3 lg:px-4"}>
      <p className="text-[11px] tracking-[0.16em] text-accent uppercase">News</p>
      <h2 className="mt-1 text-2xl tracking-tight">What moved</h2>
      <p className="mt-1 text-sm text-white/50">The wire is CoinDesk, Decrypt, the BBC, and the rest that answered. The headline is theirs.</p>
      {rows == null ? <p className="mt-4 text-sm text-white/45">Pulling the wires.</p> : null}
      {rows && shown.length === 0 ? <p className="mt-4 text-sm text-white/45">The wires did not answer.</p> : null}
      <ul className="mt-2">
        {shown.map((row) => (
          <li key={row.id} className="border-b border-white/10 py-4">
            <button type="button" onClick={() => openArticle({ title: row.title, source: row.source, url: row.url, blurb: row.body })} className="flex w-full gap-3 text-left">
              {row.image ? (
                <img src={row.image} alt="" className="size-11 shrink-0 rounded-xl object-cover" />
              ) : (
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 text-xs font-semibold">{row.source.slice(0, 2)}</span>
              )}
              <span className="min-w-0">
                <span className="block text-base font-semibold leading-snug">{row.title}</span>
                {row.body ? <span className="mt-1 block text-sm leading-relaxed text-white/70">{row.body}</span> : null}
                <span className="mt-2 block text-xs text-[#7eb6ff]">
                  {row.source}
                  {ago(row.at) ? ` · ${ago(row.at)}` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
