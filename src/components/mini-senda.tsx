/** The computer the agents live in. It knows the page, and it can take the person there. */

import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { listWorkers, type Worker } from "@/lib/agent-workspace";
import { CONTRACT_REGISTRY } from "@/lib/contract-registry";
import { agentDoor, ask, pageTokens, sense, type Organ } from "@/lib/organism";

export function MiniSenda({ pathname }: { pathname: string }) {
  const navigate = useNavigate();
  const here = sense(pathname);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [said, setSaid] = useState("");
  const [agents, setAgents] = useState<Worker[]>([]);

  useEffect(() => {
    const pull = () => setAgents(listWorkers().slice(0, 4));
    pull();
    window.addEventListener("storage", pull);
    return () => window.removeEventListener("storage", pull);
  }, [pathname]);

  function go(page: Organ, line: string) {
    setSaid(line);
    void navigate({ to: page.path as "/", search: (page.search || {}) as never });
  }

  const tokens = pageTokens(here);
  const ids = new Set(here.contracts);
  const contracts = CONTRACT_REGISTRY.filter((row) => ids.has(row.id) || row.href === here.path).slice(0, 3);

  return (
    <div className="pointer-events-none fixed right-3 z-[45] w-[min(22rem,calc(100vw-1.5rem))] bottom-[calc(9.6rem+env(safe-area-inset-bottom))] lg:bottom-4">
      {open ? (
        <div className="metal-glass pointer-events-auto mb-2 overflow-hidden rounded-[22px] p-3 text-white">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] tracking-[0.16em] text-[#d6ff4a] uppercase">Mini Senda</p>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-white/50">Close</button>
          </div>
          <p className="mt-2 text-sm">{here.title}</p>
          <p className="text-xs text-white/50">{here.line}</p>
          {tokens.length ? (
            <p className="mt-2 text-[11px] text-white/60">Moves {tokens.map((row) => `${row.symbol} on ${row.chain}`).join(" · ")}</p>
          ) : null}
          {contracts.length ? (
            <ul className="mt-2 space-y-1">
              {contracts.map((row) => (
                <li key={row.id} className="truncate font-mono text-[10px] text-white/45">{row.name} {row.address || "built by the venue"}</li>
              ))}
            </ul>
          ) : null}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const page = ask(q);
              if (!page) {
                setSaid("That is not a page on this desk.");
                return;
              }
              setQ("");
              go(page, `Taking you to ${page.title}.`);
            }}
          >
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="Take me to…"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none"
            />
            <button type="submit" className="rounded-xl bg-white px-3 text-sm font-semibold text-black">Go</button>
          </form>
          {said ? <p className="mt-2 text-xs text-[#d6ff4a]">{said}</p> : null}
          <div className="mt-3">
            <p className="text-[10px] tracking-[0.14em] text-white/35 uppercase">In this computer</p>
            {agents.length ? (
              <ul className="mt-2 space-y-1">
                {agents.map((agent) => {
                  const door = agentDoor(agent.tools);
                  return (
                    <li key={agent.id}>
                      <button
                        type="button"
                        onClick={() => go(door, `${agent.name} is taking you to ${door.title}. It still cannot sign.`)}
                        className="flex w-full items-baseline justify-between gap-2 rounded-xl px-2 py-1.5 text-left hover:bg-white/5"
                      >
                        <span className="text-sm">{agent.name}</span>
                        <span className="text-[10px] text-white/40">{door.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <button type="button" onClick={() => go(sense("/agents"), "Opening Agents so one can live here.")} className="mt-2 text-left text-xs text-white/55">
                No agent is in this computer yet. Open Agents.
              </button>
            )}
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((on) => !on)}
        className="metal-glass pointer-events-auto ml-auto flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-white"
      >
        <span className="size-1.5 rounded-full bg-[#d6ff4a]" />
        Agents · {here.title}
      </button>
    </div>
  );
}
