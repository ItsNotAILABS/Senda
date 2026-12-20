import { useEffect, useRef, useState } from "react";
import { askTeam } from "@/lib/agent-team";
import { bookSignals } from "@/lib/book-strategies";
import { spendCap } from "@/lib/spend-cap";
import { formatPremium, formatUsd, type HouseListing } from "@/lib/sol-house";
import type { Worker } from "@/lib/agent-workspace";

export type StudioDesk = "floor" | "any" | "play" | "trade" | "harness" | "kit" | "robo" | "forge" | "actors" | "chain";

type Seat = "floor" | "trade" | "harness" | "play" | "forge";

type Line = { id: string; who: "you" | Seat; text: string; at: number; model?: string };

const SEATS: { id: Seat; name: string; job: string; desk: StudioDesk }[] = [
  { id: "floor", name: "Floor", job: "Reads the book. Names cheap and rich.", desk: "floor" },
  { id: "trade", name: "Trade", job: "Names the size. Does not sign.", desk: "trade" },
  { id: "harness", name: "Harness", job: "Holds the cap. You still sign.", desk: "harness" },
  { id: "play", name: "Playbook", job: "Keeps your sentence. Does not invent a fill.", desk: "play" },
  { id: "forge", name: "Forge", job: "A build stays a note until you open it.", desk: "forge" },
];

function seatOf(id: Seat) {
  return SEATS.find((seat) => seat.id === id) ?? SEATS[0];
}

function dollars(text: string): number | null {
  const m = text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mentioned(text: string, names: HouseListing[]): HouseListing | null {
  const lower = text.toLowerCase();
  return names.find((row) => row.symbol && lower.includes(row.symbol.toLowerCase())) ?? null;
}

function route(text: string, names: HouseListing[]): Seat[] {
  const t = text.toLowerCase();
  const hits: Seat[] = [];
  if (/\b(buy|sell|long|short|trade|swap)\b/.test(t) || mentioned(text, names)) hits.push("trade");
  if (/\b(cap|promise|sign|queue|grant)\b/.test(t)) hits.push("harness");
  if (/\b(cheap|rich|book|watch|strategy)\b/.test(t)) hits.push("floor");
  if (/\b(build|forge|make|agent)\b/.test(t)) hits.push("forge");
  if (/\b(play|pool|sentence)\b/.test(t)) hits.push("play");
  if (!hits.length) hits.push("floor", "harness");
  return hits.filter((seat, i) => hits.indexOf(seat) === i).slice(0, 3);
}

function speak(seat: Seat, text: string, names: HouseListing[]): string {
  const name = mentioned(text, names);
  const size = dollars(text);
  const cap = spendCap();
  if (seat === "trade") {
    if (!name) return "Name the market. Trade will not pick one for you, and it will not sign.";
    const asked = size == null ? "You did not write a size." : size > cap ? `$${size} is over the $${cap} cap. The signature would be $${cap}.` : `The size on the page would be $${size}.`;
    return `${name.symbol} last ${formatUsd(name.last)}, ${formatPremium(name.premium)} versus the mark. ${asked} Opening Trade does not sign. You do.`;
  }
  if (seat === "harness") {
    return `The cap on this desk is $${cap}. A queue can sit under it. Nothing in this thread signs, and nothing here spends.`;
  }
  if (seat === "floor") {
    const rows = bookSignals(names).slice(0, 3);
    if (!rows.length) return "Nothing on the book is 2% through its mark. Floor will not invent a name.";
    return rows.map((row) => `${row.side === "buy" ? "Cheap" : "Rich"} · ${row.symbol} ${formatPremium(row.premium)}`).join("\n");
  }
  if (seat === "play") {
    const line = text.trim();
    return line ? `The sentence is: ${line}. Playbook does not turn that into a fill.` : "Write the sentence. Playbook will not write it for you.";
  }
  return "Forge can keep this as a note. It does not deploy, and it does not get a key from this thread.";
}

export function AgentStudio({
  names,
  workers,
  onOpenDesk,
  onOpenAgent,
}: {
  names: HouseListing[];
  workers: Worker[];
  onOpenDesk: (desk: StudioDesk) => void;
  onOpenAgent: (id: string) => void;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState("");
  const [seat, setSeat] = useState<Seat | "team">("team");
  const [asking, setAsking] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [lines]);

  function facts(): string {
    const rows = names.filter((row) => row.symbol && row.last > 0).slice(0, 12);
    const book = rows.map((row) => `${row.symbol} last ${formatUsd(row.last)} ${formatPremium(row.premium)}`).join("\n");
    return `Cap $${spendCap()}.\n${book || "No priced names were attached."}`;
  }

  async function send() {
    const text = draft.trim();
    if (!text || asking) return;
    const now = Date.now();
    setLines((prev) => [...prev, { id: `${now}-you`, who: "you", text, at: now }]);
    setDraft("");
    setAsking(true);
    try {
      const answer = await askTeam({ data: { text, seat, facts: facts() } });
      if (!answer.ok) throw new Error(answer.error);
      setLines((prev) => [
        ...prev,
        ...answer.lines.map((line, i) => ({ id: `${now}-${line.seat}`, who: line.seat, text: line.text, at: now + i + 1, model: answer.model })),
      ]);
    } catch (error) {
      const who = seat === "team" ? route(text, names) : [seat];
      setLines((prev) => [
        ...prev,
        ...who.map((id, i) => ({ id: `${now}-local-${id}`, who: id, text: speak(id, text, names), at: now + i + 1 })),
        { id: `${now}-miss`, who: "harness" as const, text: error instanceof Error ? error.message : "The model did not answer. The desk answered from the book instead.", at: now + 9 },
      ]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 bg-[#07080c] text-white">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/10 md:flex">
        <p className="px-4 pt-4 font-mono text-[10px] tracking-[0.18em] text-white/35 uppercase">Team</p>
        <div className="mt-2 flex flex-col gap-1 px-2">
          <button type="button" onClick={() => setSeat("team")} className={`rounded-2xl px-3 py-2 text-left ${seat === "team" ? "bg-white text-black" : "hover:bg-white/5"}`}>
            <span className="block text-sm font-semibold">All of them</span>
            <span className={`block text-xs ${seat === "team" ? "text-black/60" : "text-white/40"}`}>The line goes to whoever it is for.</span>
          </button>
          {SEATS.map((row) => (
            <button key={row.id} type="button" onClick={() => setSeat(row.id)} className={`rounded-2xl px-3 py-2 text-left ${seat === row.id ? "bg-white text-black" : "hover:bg-white/5"}`}>
              <span className="block text-sm font-semibold">{row.name}</span>
              <span className={`block text-xs ${seat === row.id ? "text-black/60" : "text-white/40"}`}>{row.job}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 px-4 font-mono text-[10px] tracking-[0.18em] text-white/35 uppercase">Yours</p>
        <div className="mt-2 flex flex-col gap-1 px-2 pb-4">
          {workers.slice(0, 6).map((row) => (
            <button key={row.id} type="button" onClick={() => onOpenAgent(row.id)} className="rounded-2xl px-3 py-2 text-left text-sm hover:bg-white/5">
              {row.name}
            </button>
          ))}
          {workers.length === 0 ? <p className="px-3 text-xs text-white/35">No agent of yours yet. Open Agents to make one.</p> : null}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">{seat === "team" ? "The desk" : seatOf(seat).name}</p>
            <p className="text-xs text-white/40">{seat === "team" ? "Five seats. One thread. Nobody signs from here." : seatOf(seat).job}</p>
          </div>
          {seat !== "team" ? (
            <button type="button" onClick={() => onOpenDesk(seatOf(seat).desk)} className="h-9 rounded-full border border-white/15 px-3 text-xs font-semibold">Open {seatOf(seat).name}</button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
          {lines.length === 0 ? (
            <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
              <h1 className="font-display text-4xl tracking-tight">What should the desk do?</h1>
              <p className="mt-3 text-sm leading-relaxed text-white/45">Ask the team, or one seat. They answer from the live book and the cap. A signature still happens on the desk, with your wallet.</p>
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
              {lines.map((line) => line.who === "you" ? (
                <div key={line.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-3xl bg-white px-4 py-3 text-sm text-black">{line.text}</div>
                </div>
              ) : (
                <div key={line.id} className="max-w-[90%]">
                  <p className="font-mono text-[10px] tracking-[0.16em] text-white/40 uppercase">{seatOf(line.who).name}{line.model ? ` · ${line.model}` : ""}</p>
                  <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap text-white/90">{line.text}</p>
                </div>
              ))}
              <div ref={end} />
            </div>
          )}
          {asking ? <p className="mx-auto mt-3 max-w-2xl font-mono text-xs text-white/40">Asking Grok…</p> : null}
        </div>
        <form
          className="px-3 pb-4"
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
        >
          <div className="mx-auto w-full max-w-2xl">
            <div className="mb-2 flex gap-1 overflow-x-auto md:hidden">
              <button type="button" onClick={() => setSeat("team")} className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${seat === "team" ? "bg-white text-black" : "bg-white/10"}`}>Team</button>
              {SEATS.map((row) => (
                <button key={row.id} type="button" onClick={() => setSeat(row.id)} className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold ${seat === row.id ? "bg-white text-black" : "bg-white/10"}`}>{row.name}</button>
              ))}
            </div>
            <div className="flex items-end gap-2 rounded-[28px] border border-white/10 bg-white/5 p-2">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder={seat === "team" ? "Ask the desk" : `Ask ${seatOf(seat).name}`}
                className="max-h-32 min-h-12 flex-1 resize-none bg-transparent px-3 py-3 text-base outline-none placeholder:text-white/35"
              />
              <button type="submit" disabled={!draft.trim() || asking} aria-label="Send" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-lg font-semibold text-black disabled:opacity-40">↑</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
