import { useEffect, useState } from "react";
import { toast } from "sonner";
import { InstrumentCard } from "@/components/desk-card";
import type { AgentCard } from "@/lib/agent-cards";
import { flipStar, listPools, listTray } from "@/lib/agent-cards";

function Row({ title, cards, onStar }: { title: string; cards: AgentCard[]; onStar: (id: string) => void }) {
  if (!cards.length) return null;
  return (
    <div>
      <p className="px-1 font-mono text-[10px] tracking-[0.16em] text-white/40 uppercase">{title}</p>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {cards.map((card) => (
          <div key={card.id} className="w-[240px] shrink-0">
            <InstrumentCard
              title={card.title}
              sub={card.by ? `${card.sub} · ${card.by}` : card.sub}
              value={card.value}
              change={card.change}
              starred={card.starred}
              onStar={() => onStar(card.id)}
              onOpen={() => toast.message(card.sign)}
              points={card.points}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function AgentTray({ beat }: { beat: number }) {
  const [tray, setTray] = useState<AgentCard[]>([]);
  const [pools, setPools] = useState<AgentCard[]>([]);
  const [mint, setMint] = useState("");
  const [line, setLine] = useState("");

  useEffect(() => {
    let live = true;
    void listTray()
      .then((row) => {
        if (!live) return;
        setTray(row.cards);
      })
      .catch(() => {
        if (live) setLine("The tray did not load.");
      });
    return () => {
      live = false;
    };
  }, [beat]);

  async function star(id: string) {
    try {
      const row = await flipStar({ data: { id } });
      const mark = (card: AgentCard) => (card.id === row.id ? { ...card, starred: row.starred } : card);
      setTray((cards) => cards.map(mark));
      setPools((cards) => cards.map(mark));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The star did not stick.");
    }
  }

  async function pull() {
    const id = mint.trim();
    if (id.length < 32) {
      toast.message("Paste the mint.");
      return;
    }
    try {
      const row = await listPools({ data: { mint: id } });
      setPools(row.cards);
      setLine(row.line);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The pools did not answer.");
    }
  }

  return (
    <div className="mb-3 space-y-3">
      <Row title="Light tray" cards={tray} onStar={(id) => void star(id)} />
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void pull();
        }}
      >
        <input
          value={mint}
          onChange={(event) => setMint(event.target.value.trim())}
          placeholder="Mint for pool cards"
          className="min-h-11 min-w-0 flex-1 rounded-full bg-white/10 px-3 font-mono text-xs"
        />
        <button type="submit" className="min-h-11 shrink-0 rounded-full bg-[#e6c15a] px-4 text-sm font-semibold text-black">
          Pools
        </button>
      </form>
      <Row title="Pools · signature still required" cards={pools} onStar={(id) => void star(id)} />
      {line ? <p className="px-1 text-xs text-white/45">{line}</p> : null}
    </div>
  );
}
