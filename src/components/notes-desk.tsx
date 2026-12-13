import { useEffect, useState } from "react";

type Note = { id: string; title: string; body: string; at: number };
const KEY = "senda.user.notes.v1";

function load(): Note[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY) || "[]") as Note[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function NotesDesk() {
  const [rows, setRows] = useState<Note[]>([]);
  const [id, setId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const next = load();
    setRows(next);
    setId(next[0]?.id ?? null);
    setTitle(next[0]?.title ?? "");
    setBody(next[0]?.body ?? "");
  }, []);

  function open(row: Note | null) {
    setId(row?.id ?? null);
    setTitle(row?.title ?? "");
    setBody(row?.body ?? "");
  }

  function save() {
    const text = body.trim();
    const name = title.trim() || text.slice(0, 42) || "Note";
    if (!text && !title.trim()) return;
    const now = Date.now();
    const next = id
      ? rows.map((row) => (row.id === id ? { ...row, title: name, body: text, at: now } : row))
      : [{ id: `${now}`, title: name, body: text, at: now }, ...rows];
    const kept = next.slice(0, 80);
    setRows(kept);
    window.localStorage.setItem(KEY, JSON.stringify(kept));
    setId(id ?? kept[0]?.id ?? null);
    setTitle(name);
  }

  function remove(noteId: string) {
    const next = rows.filter((row) => row.id !== noteId);
    setRows(next);
    window.localStorage.setItem(KEY, JSON.stringify(next));
    if (id === noteId) open(next[0] ?? null);
  }

  const shown = rows.filter((row) => `${row.title} ${row.body}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <section className="grid gap-3 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div className="glass-sheet rounded-[28px] p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Notes</p>
          <button type="button" onClick={() => open(null)} className="h-9 rounded-full bg-white px-3 text-xs font-semibold text-black">New</button>
        </div>
        <p className="mt-2 text-xs text-white/45">Yours. They stay on this phone. Feedback is the other tab.</p>
        <input value={q} onChange={(event) => setQ(event.target.value.slice(0, 80))} placeholder="Search notes" className="mt-3 h-10 w-full rounded-full border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <ul className="mt-3 max-h-[50vh] space-y-1 overflow-auto">
          {shown.map((row) => (
            <li key={row.id}>
              <button type="button" onClick={() => open(row)} className={`w-full rounded-2xl px-3 py-2 text-left ${row.id === id ? "bg-white/10" : ""}`}>
                <span className="block truncate text-sm font-semibold">{row.title}</span>
                <span className="block truncate text-[11px] text-white/40">{row.body || "Empty"}</span>
                <span className="mt-0.5 block text-[10px] text-white/30">{new Date(row.at).toLocaleString()}</span>
              </button>
            </li>
          ))}
          {shown.length === 0 ? <li className="px-1 text-xs text-white/40">{rows.length ? "Nothing matches." : "No notes yet. Write one."}</li> : null}
        </ul>
      </div>
      <div className="glass-sheet rounded-[28px] p-4">
        <input value={title} onChange={(event) => setTitle(event.target.value.slice(0, 80))} placeholder="Title" className="w-full bg-transparent text-xl font-semibold outline-none placeholder:text-white/30" />
        <textarea value={body} onChange={(event) => setBody(event.target.value.slice(0, 8000))} rows={14} placeholder="Write it here." className="mt-3 w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-white/30" />
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={save} className="h-11 rounded-full bg-[#d6ff4a] px-5 text-sm font-semibold text-black">Save</button>
          {id ? <button type="button" onClick={() => remove(id)} className="h-11 rounded-full bg-white/10 px-4 text-sm text-white/70">Delete</button> : null}
        </div>
      </div>
    </section>
  );
}
