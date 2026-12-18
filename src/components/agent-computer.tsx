import { useEffect, useRef, useState } from "react";
import { agentNet } from "@/lib/agent-look";
import { outUi, quoteJup } from "@/lib/jup-exec";
import { recentMemories } from "@/lib/agent-memory";
import { writeLog } from "@/lib/agent-envelope";
import { spendCap } from "@/lib/spend-cap";
import { wrappedUsdc } from "@/lib/vault-wrap";
import { formatPremium, type HouseListing } from "@/lib/sol-house";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

type Line = { who: "you" | "box"; text: string };

/** A closed computer. Every command calls something the app already does. */
export function AgentComputer({ names, envelopeId }: { names: HouseListing[]; envelopeId: string | null }) {
  const wallet = useWallet();
  const owner = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  const [lines, setLines] = useState<Line[]>([
    { who: "box", text: "Senda computer. This machine reads the desk. It does not hold a key." },
    { who: "box", text: "book · quote SYMBOL · web … · open https://… · post https://… {json} · memory · vault · note … · clear" },
  ]);
  const [cmd, setCmd] = useState("");
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState("");
  const screen = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const paint = () => setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    paint();
    const id = window.setInterval(paint, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const node = screen.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [lines, busy]);

  async function answer(raw: string): Promise<string> {
    const parts = raw.trim().split(/\s+/);
    const op = (parts[0] || "").toLowerCase();
    const rest = parts.slice(1).join(" ");
    if (!op || op === "help" || op === "ls") return "book · quote SYMBOL · web query · open https://… · post https://… {json} · memory · vault · note … · date · whoami · clear";
    if (op === "date") return new Date().toString();
    if (op === "whoami") return envelopeId ? `agent ${envelopeId}` : "desk";
    if (op === "web" || op === "open" || op === "get" || op === "post") {
      const mode = op === "web" ? "web" : op === "post" ? "post" : "get";
      const split = op === "post" ? rest.split(/\s+/) : [];
      const q = op === "post" ? split[0] || "" : rest;
      const body = op === "post" ? split.slice(1).join(" ") : undefined;
      const net = await agentNet({ data: { op: mode, q, body } });
      if (net.hits.length) return net.hits.map((hit) => `${hit.title}\n${hit.url}`).join("\n\n");
      return net.status ? `${net.status} ${net.url || ""}\n${net.text}` : net.text;
    }
    if (op === "book") {
      return names
        .slice(0, 8)
        .map((n) => `${n.symbol} ${formatPremium(n.premium)}`)
        .join("\n");
    }
    if (op === "quote") {
      const name = names.find((n) => n.symbol.toLowerCase() === rest.toLowerCase());
      if (!name) return "Name that symbol. It has to be on the PreStocks book.";
      const q = await quoteJup({ data: { mint: name.mint, usd: 10, side: "buy" } });
      if ("error" in q) return q.error;
      return `$10 of ${name.symbol} → ${outUi(q, 6).toFixed(4)} · ${q.route[0] || "Jupiter"}`;
    }
    if (op === "memory") {
      const rows = recentMemories();
      if (rows.length === 0) return "No past send in this browser.";
      return rows.map((m) => `${m.side} ${m.symbol} $${m.usd}`).join("\n");
    }
    if (op === "vault") {
      if (!owner) return "No wallet connected. The vault wraps a wallet, it does not replace one.";
      return `Wrapped $${wrappedUsdc(owner).toFixed(2)} of ${owner.slice(0, 4)}… · send cap $${spendCap()}. The USDC is still in the wallet.`;
    }
    if (op === "note") {
      if (!rest) return "Write the note after the word note.";
      if (envelopeId) writeLog(envelopeId, rest);
      return envelopeId ? "Written to this agent's log." : "No agent selected, so it was not filed.";
    }
    return "Unknown. book · quote SYMBOL · web … · open https://… · post https://… · memory · vault · note …";
  }

  async function go(raw: string) {
    const text = raw.trim();
    if (!text || busy) return;
    if (text === "clear") {
      setCmd("");
      setLines([]);
      return;
    }
    setCmd("");
    setBusy(true);
    setLines((ls) => [...ls, { who: "you", text }]);
    try {
      const textOut = await answer(text);
      setLines((ls) => [...ls, { who: "box", text: textOut }]);
    } catch (e) {
      setLines((ls) => [...ls, { who: "box", text: e instanceof Error ? e.message : "That command failed." }]);
    } finally {
      setBusy(false);
      field.current?.focus();
    }
  }

  return (
    <div className="mb-4 overflow-hidden rounded-[22px] border border-white/15 bg-[#1a1c20] shadow-[0_20px_50px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-2 bg-[#2a2d33] px-3 py-2">
        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
        <span className="size-2.5 rounded-full bg-[#febc2e]" />
        <span className="size-2.5 rounded-full bg-[#28c840]" />
        <p className="min-w-0 flex-1 truncate text-center font-mono text-[11px] text-white/70">senda — {envelopeId ? "this agent" : "desk"}</p>
        <p className="font-mono text-[11px] tabular-nums text-white/45">{clock}</p>
      </div>
      <div
        ref={screen}
        onClick={() => field.current?.focus()}
        className="h-[min(52dvh,440px)] cursor-text overflow-y-auto bg-[#07080b] px-3 py-3 font-mono text-[13px] leading-relaxed"
      >
        {lines.map((l, i) => (
          <p key={i} className={l.who === "you" ? "whitespace-pre-wrap text-white" : "whitespace-pre-wrap text-[#c8e6a0]"}>
            {l.who === "you" ? <span className="text-white/40">senda@desk:~$ </span> : null}
            {l.text}
          </p>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void go(cmd);
          }}
          className="mt-1 flex items-center"
        >
          <span className="shrink-0 text-white/40">{busy ? "" : "senda@desk:~$ "}</span>
          <input
            ref={field}
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            disabled={busy}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label="Computer command"
            className="min-w-0 flex-1 bg-transparent text-white caret-[#d6ff4a] outline-none disabled:opacity-60"
          />
        </form>
      </div>
      <div className="flex items-center justify-between bg-[#121418] px-3 py-1.5 font-mono text-[10px] tracking-wide text-white/40 uppercase">
        <span>{busy ? "Running" : "Ready"}</span>
        <span>No key on this machine</span>
      </div>
    </div>
  );
}
