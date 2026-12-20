/** The computer on the page. It still knows where you are, it still takes you there, and the agent uses this same machine. */

import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { listWorkers, type Worker } from "@/lib/agent-workspace";
import { CONTRACT_REGISTRY } from "@/lib/contract-registry";
import { agentDoor, ask, pageTokens, sense, type Organ } from "@/lib/organism";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

const BOXES: { id: string; title: string; line: string; page?: string; cmd?: string }[] = [
  { id: "swap", title: "Swap", line: "Convert", page: "/wallet" },
  { id: "send", title: "Send", line: "USDC", page: "/payments" },
  { id: "trade", title: "Trade", line: "The book", page: "/invest" },
  { id: "portfolio", title: "Portfolio", line: "What you hold", page: "/vault" },
  { id: "scan", title: "Scan", line: "The book", cmd: "scan" },
  { id: "fee", title: "Fee", line: "On $25", cmd: "fee 25" },
];

export function MiniSenda({ pathname }: { pathname: string }) {
  const navigate = useNavigate();
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const here = sense(pathname);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [said, setSaid] = useState("");
  const [agents, setAgents] = useState<Worker[]>([]);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [cmd, setCmd] = useState("");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const names = useRef<import("@/lib/sol-house").HouseListing[]>([]);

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

  async function run(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    setBusy(true);
    setCmd("");
    try {
      if (!names.current.length && /^(scan|book|quote)\b/i.test(text)) {
        const { getHouse } = await import("@/lib/sol-house");
        names.current = await getHouse();
      }
      const { deskCommand } = await import("@/components/agent-computer");
      const answer = await deskCommand(text, { names: names.current, owner, envelopeId: agentId });
      setOut(answer ?? "That is not a command on this computer.");
    } catch (error) {
      setOut(error instanceof Error ? error.message : "That command failed.");
    } finally {
      setBusy(false);
    }
  }

  const tokens = pageTokens(here);
  const ids = new Set(here.contracts);
  const contracts = CONTRACT_REGISTRY.filter((row) => ids.has(row.id) || row.href === here.path).slice(0, 3);
  const seated = agents.find((agent) => agent.id === agentId);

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
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {BOXES.map((box) => (
              <button
                key={box.id}
                type="button"
                onClick={() => {
                  if (box.page) go(sense(box.page), `Taking you to ${box.title}.`);
                  else if (box.cmd) void run(box.cmd);
                }}
                className="rounded-2xl bg-black/40 px-2 py-2 text-left"
              >
                <span className="block text-sm font-semibold">{box.title}</span>
                <span className="block text-[10px] text-white/45">{box.line}</span>
              </button>
            ))}
          </div>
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
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void run(cmd);
            }}
          >
            <input
              value={cmd}
              onChange={(event) => setCmd(event.target.value)}
              placeholder={seated ? `${seated.name} · book, quote, fee` : "book · quote · fee · scan"}
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs outline-none"
            />
            <button type="submit" disabled={busy} className="rounded-xl bg-white px-3 text-sm font-semibold text-black">Run</button>
          </form>
          {out ? <p className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-[#c8e6a0]">{out}</p> : null}
          <div className="mt-3">
            <p className="text-[10px] tracking-[0.14em] text-white/35 uppercase">In this computer</p>
            {agents.length ? (
              <ul className="mt-2 space-y-1">
                {agents.map((agent) => {
                  const door = agentDoor(agent.tools);
                  const on = agent.id === agentId;
                  return (
                    <li key={agent.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAgentId(agent.id);
                          setSaid(`${agent.name} is on this computer. It still cannot sign.`);
                        }}
                        className={`min-w-0 flex-1 rounded-xl px-2 py-1.5 text-left text-sm ${on ? "bg-white/10" : "hover:bg-white/5"}`}
                      >
                        {agent.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => go(door, `${agent.name} is taking you to ${door.title}. It still cannot sign.`)}
                        className="shrink-0 rounded-xl px-2 py-1.5 text-[10px] text-white/40"
                      >
                        {door.title}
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
