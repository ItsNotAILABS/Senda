import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { addTalk, listTalks, type Talk } from "@/lib/idea-talk";
import { listVows, movePct, researchOk, reward, saveVow, type Vow } from "@/lib/conviction";
import { loadFeed, pushPost } from "@/lib/social";
import { searchTape, type TapeRow } from "@/lib/world-book";
import { cn } from "@/lib/utils";

function money(n: number): string {
  if (!(n > 0)) return "—";
  if (n < 1) return `$${n.toPrecision(3)}`;
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : 4 })}`;
}

function age(at: number): string {
  const mins = Math.max(0, Date.now() - at) / 60_000;
  if (mins < 60) return `${Math.max(1, Math.round(mins))}m`;
  if (mins < 60 * 48) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

export function IdeaDesk() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<TapeRow[]>([]);
  const [pick, setPick] = useState<TapeRow | null>(null);
  const [side, setSide] = useState<"long" | "short">("long");
  const [size, setSize] = useState("25");
  const [thesis, setThesis] = useState("");
  const [rows, setRows] = useState<Vow[]>([]);
  const [talks, setTalks] = useState<Talk[]>([]);
  const [now, setNow] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const ready = researchOk(thesis);

  function load() {
    setRows(listVows());
    setTalks(listTalks());
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const needle = q.trim();
    if (needle.length < 2) {
      setHits([]);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      searchTape({ data: needle })
        .then((list) => live && setHits(list))
        .catch(() => live && setHits([]));
    }, 220);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [q]);

  useEffect(() => {
    const mints = [...new Set(rows.map((row) => row.mint))];
    if (!mints.length) return;
    let live = true;
    const pull = () => {
      fetch(`https://lite-api.jup.ag/price/v3?ids=${mints.slice(0, 40).join(",")}`)
        .then((res) => (res.ok ? res.json() : {}))
        .then((body: Record<string, { usdPrice?: number }>) => {
          if (!live) return;
          const book: Record<string, number> = {};
          for (const mint of mints) {
            const px = Number(body[mint]?.usdPrice);
            if (px > 0) book[mint] = px;
          }
          setNow(book);
        })
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [rows]);

  async function stamp() {
    if (!pick?.id || !(Number(pick.price) > 0) || !ready) return;
    setBusy(true);
    try {
      const saved = saveVow({
        symbol: pick.symbol,
        mint: pick.id,
        side,
        size: Number(size),
        entry: Number(pick.price),
        thesis,
      });
      if (!saved) return;
      pushPost(loadFeed(), { tag: "you", kind: "trade", text: thesis.trim(), symbol: pick.symbol });
      addTalk(saved.id, thesis.trim(), "you");
      setThesis("");
      load();
    } finally {
      setBusy(false);
    }
  }

  function say(vow: Vow) {
    const text = (drafts[vow.id] || "").trim();
    if (text.length < 2) return;
    addTalk(vow.id, text, "you");
    pushPost(loadFeed(), { tag: "you", kind: "trade", text, symbol: vow.symbol });
    setDrafts((cur) => ({ ...cur, [vow.id]: "" }));
    load();
  }

  const ranked = rows
    .map((row) => {
      const live = now[row.mint] || 0;
      const move = live > 0 ? movePct(row.side, row.entry, live) : null;
      const pay = move == null ? 0 : reward(move, Date.now() - row.at);
      return { row, live, move, pay };
    })
    .sort((a, b) => b.row.at - a.row.at);

  return (
    <div className="space-y-3 px-3 pt-3 pb-28">
      <header className="glass rounded-[28px] px-4 py-4">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Ideas</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Write it. Stamp the mark. Say it.</h1>
        <p className="mt-2 text-sm leading-snug text-white/60">The name comes off the book you already trade. The mark is the live price. The size is a record, not an order. Nothing here asks you to follow anyone.</p>
      </header>

      <section className="glass rounded-[24px] p-3">
        <p className="text-xs font-semibold text-white/50">1 · The name</p>
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search the book"
          className="mt-2 min-h-11 w-full rounded-full bg-black/30 px-4 text-sm outline-none"
        />
        {hits.length ? (
          <ul className="mt-2">
            {hits.slice(0, 6).map((row) => (
              <li key={row.id}>
                <button type="button" onClick={() => { setPick(row); setQ(row.symbol); setHits([]); }} className="flex w-full items-center gap-3 py-2 text-left">
                  {row.icon ? <img src={row.icon} alt="" className="size-8 rounded-full bg-white/10 object-cover" /> : <span className="grid size-8 place-items-center rounded-full bg-white/10 text-[10px] font-semibold">{row.symbol.slice(0, 3)}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{row.symbol}</span>
                    <span className="block truncate text-[11px] text-white/40">{row.name}</span>
                  </span>
                  <span className="font-mono text-sm">{money(row.price || 0)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {pick ? (
          <div className="mt-2 flex items-end justify-between border-t border-white/10 pt-3">
            <div>
              <p className="text-sm font-semibold">{pick.symbol}</p>
              <p className="text-[11px] text-white/40">Live mark</p>
            </div>
            <p className="font-mono text-3xl tabular-nums">{money(pick.price || 0)}</p>
          </div>
        ) : null}
      </section>

      <section className="glass rounded-[24px] p-3">
        <p className="text-xs font-semibold text-white/50">2 · The idea</p>
        <div className="mt-2 flex gap-2">
          {(["long", "short"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setSide(id)} className={cn("min-h-10 flex-1 rounded-full text-sm font-semibold capitalize", side === id ? "gloss-yellow" : "glass")}>
              {id}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-xs text-white/45">
          Size, a record in dollars
          <input value={size} onChange={(event) => setSize(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-12 w-full rounded-2xl bg-black/30 px-4 font-mono text-lg outline-none" />
        </label>
        <label className="mt-3 block text-xs text-white/45">
          Why this, why now, what would prove you wrong
          <textarea value={thesis} onChange={(event) => setThesis(event.target.value)} className="mt-1 min-h-28 w-full rounded-2xl bg-black/30 px-4 py-3 text-sm leading-snug outline-none" />
        </label>
        <p className={cn("mt-2 text-xs", ready ? "text-[#c6f56a]" : "text-white/40")}>{ready ? "The idea holds." : "A few sentences. A ticker is not an idea."}</p>
        <button type="button" disabled={busy || !ready || !pick || !(Number(pick.price) > 0) || !(Number(size) > 0)} onClick={() => void stamp()} className="gloss-yellow mt-3 min-h-12 w-full rounded-full text-sm font-semibold disabled:opacity-40">
          {busy ? "Stamping" : "Stamp this mark"}
        </button>
        {pick ? (
          <Link to="/wallet" search={{ buy: pick.symbol }} className="mt-2 flex min-h-11 items-center justify-center rounded-full text-sm text-white/70">
            Trade {pick.symbol} on the swap
          </Link>
        ) : null}
      </section>

      <section className="space-y-2">
        <p className="px-1 text-xs font-semibold text-white/50">3 · On the desk</p>
        {ranked.map(({ row, live, move, pay }) => (
          <article key={row.id} className="glass rounded-[24px] p-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold">{row.symbol} · {row.side} · ${row.size}</p>
              <p className={cn("font-mono text-sm", (move || 0) > 0 ? "text-[#c6f56a]" : "text-white/50")}>{move == null ? "—" : `${move >= 0 ? "+" : ""}${move.toFixed(2)}%`}</p>
            </div>
            <p className="mt-1 font-mono text-[11px] text-white/40">In at {money(row.entry)} · now {live > 0 ? money(live) : "—"} · {age(row.at)}{pay > 0 ? ` · stood ${pay.toFixed(2)}` : ""}</p>
            <p className="mt-2 text-sm leading-snug text-white/75">{row.thesis}</p>
            <ul className="mt-2 space-y-1">
              {talks.filter((talk) => talk.vowId === row.id).slice(0, 6).map((talk) => (
                <li key={talk.id} className="rounded-2xl bg-black/25 px-3 py-2 text-sm leading-snug">
                  <span className="text-[10px] tracking-wide text-white/35 uppercase">{talk.who === "agent" ? "Agent" : "You"}</span>
                  <span className="mt-0.5 block">{talk.text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <input
                value={drafts[row.id] || ""}
                onChange={(event) => setDrafts((cur) => ({ ...cur, [row.id]: event.target.value }))}
                placeholder="Say something about this mark"
                className="min-h-11 min-w-0 flex-1 rounded-full bg-black/30 px-4 text-sm outline-none"
              />
              <button type="button" onClick={() => say(row)} className="gloss-yellow min-h-11 rounded-full px-4 text-sm font-semibold">Post</button>
            </div>
          </article>
        ))}
        {ranked.length === 0 ? <p className="glass rounded-[24px] px-4 py-6 text-sm text-white/50">Nothing stamped. The clock starts at the mark, not at the sentence.</p> : null}
      </section>
    </div>
  );
}
