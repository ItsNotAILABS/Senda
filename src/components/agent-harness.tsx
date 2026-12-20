import { useEffect, useState } from "react";
import { readHarnessToken, writeHarnessToken } from "@/lib/harness-token";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ProPanel } from "@/components/pro-panel";
import { ProSnipe } from "@/components/pro-snipe";
import { connectPhantom } from "@/lib/phantom";
import { runPrestock } from "@/lib/prestock";

const TOKEN = "senda.harness.token";

type Strategy = { id: string; name: string; executable: boolean };
type Mission = { id: string; strategyId: string; bankrollUsd: number; aimUsd: number; spentUsd: number; leftToday: number; status: string };
type Intent = { id: string; symbol: string; side: string; usd: number; status: string; mint: string; why: string; signature: string };

async function call(token: string, method: string, params?: Record<string, unknown>) {
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ method, params: params || {} }),
  });
  const body = (await res.json()) as { result?: Record<string, unknown>; error?: string };
  if (!res.ok || body.error) throw new Error(body.error || "The harness did not answer.");
  return body.result || {};
}

/** The token an outside agent uses. It can queue. It cannot sign. */
export function AgentHarness() {
  const [token, setToken] = useState("");
  const [shown, setShown] = useState("");
  const [busy, setBusy] = useState("");
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [strategyId, setStrategyId] = useState("");
  const [missions, setMissions] = useState<Mission[]>([]);
  const [bankroll, setBankroll] = useState(20);
  const [aim, setAim] = useState(0.5);

  useEffect(() => {
    let live = true;
    void connectPhantom({ onlyIfTrusted: true })
      .then((addr) => {
        if (!live) return;
        const saved = readHarnessToken(addr || "");
        if (saved) setToken(saved);
      })
      .catch(() => {
        if (!live) return;
        const saved = readHarnessToken("");
        if (saved) setToken(saved);
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let live = true;
    void call(token, "list_strategies")
      .then((data) => {
        if (!live) return;
        const rows = ((data.strategies as Strategy[]) || []).filter((row) => row.executable);
        setStrategies(rows);
        setStrategyId((cur) => cur || rows[0]?.id || "");
      })
      .catch(() => undefined);
    void call(token, "list_missions")
      .then((data) => {
        if (live) setMissions(((data.missions as Mission[]) || []).filter((row) => row.status === "open"));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [token]);

  async function open() {
    setBusy("open");
    try {
      const owner = await connectPhantom({ onlyIfTrusted: true }).catch(() => "");
      const data = await call("", "open_harness", { owner });
      const next = String(data.token || "");
      if (!next) throw new Error("The harness did not return a token.");
      writeHarnessToken(owner, next);
      setToken(next);
      setShown(next);
      toast.success("Harness open. Copy the token if another agent should use it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The harness did not open.");
    } finally {
      setBusy("");
    }
  }

  async function mission() {
    if (!token || !strategyId) return;
    setBusy("mission");
    try {
      await call(token, "open_mission", { strategyId, bankrollUsd: bankroll, aimUsd: aim });
      const data = await call(token, "list_missions");
      setMissions(((data.missions as Mission[]) || []).filter((row) => row.status === "open"));
      toast.success("Mission open. An agent can queue inside today's aim.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The mission did not open.");
    } finally {
      setBusy("");
    }
  }

  async function release(id: string) {
    setBusy(id);
    try {
      await call(token, "release", { id });
      toast.success("Released. The aim comes back.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "It did not release.");
    } finally {
      setBusy("");
    }
  }

  async function sign(row: Intent) {
    const owner = await connectPhantom();
    const side = row.side === "sell" ? "sell" : "buy";
    const done = await runPrestock({ owner, mint: row.mint, side, usd: row.usd, symbol: row.symbol });
    await call(token, "mark_signed", { id: row.id, signature: done.signature, signer: owner });
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <p className="font-mono text-[10px] tracking-[0.16em] text-accent uppercase">Harness</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Give a model a budget. You still sign.</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/55">
        The door is live. Your model posts to /api/agent, or MCP at /api/mcp. The CLI is node cli/senda.mjs. It can quote and queue. The wallet on this phone signs. Nothing here is a fill until you do. The pages are under Documents.
      </p>
      <Link to="/docs/connect" className="mt-3 inline-flex min-h-10 items-center rounded-full border border-white/15 px-3 text-xs font-semibold">
        Documents · API, MCP, CLI
      </Link>
      {!token ? (
        <button type="button" disabled={busy !== ""} onClick={() => void open()} className="mt-4 min-h-12 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
          {busy === "open" ? "Opening…" : "Open a harness"}
        </button>
      ) : (
        <div className="mt-4 space-y-4">
          <ProPanel token={token} call={call} sign={sign} />
          <ProSnipe token={token} call={call} />
          {shown ? <p className="break-all rounded-2xl bg-white/5 p-3 font-mono text-[11px] text-white/70">Token, shown once: {shown}</p> : <p className="text-xs text-white/40">A token is on this phone. A model sends it as Authorization: Bearer to /api/agent or /api/mcp.</p>}
          <button
            type="button"
            onClick={() => {
              const text = `POST /api/agent\nAuthorization: Bearer ${token}\n{"method":"desk","params":{}}`;
              void navigator.clipboard.writeText(text).then(() => toast.success("Copied. Paste it to the model. It is not a wallet key.")).catch(() => toast.error("Could not copy."));
            }}
            className="min-h-10 rounded-full border border-white/15 px-3 text-xs font-semibold"
          >
            Copy the desk call
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setBankroll(20); setAim(0.5); }} className="min-h-10 rounded-full bg-white/10 px-3 text-xs">$20 · aim $0.50</button>
            <button type="button" onClick={() => { setBankroll(100); setAim(1); }} className="min-h-10 rounded-full bg-white/10 px-3 text-xs">$100 · aim $1</button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <select value={strategyId} onChange={(e) => setStrategyId(e.target.value)} className="min-h-11 rounded-2xl bg-white/5 px-3 text-sm">
              {strategies.filter((row) => row.executable).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
            <input value={bankroll} onChange={(e) => setBankroll(Number(e.target.value))} inputMode="decimal" className="min-h-11 rounded-2xl bg-white/5 px-3 font-mono text-sm" aria-label="Bankroll" />
            <input value={aim} onChange={(e) => setAim(Number(e.target.value))} inputMode="decimal" className="min-h-11 rounded-2xl bg-white/5 px-3 font-mono text-sm" aria-label="Daily aim" />
            <button type="button" disabled={busy !== ""} onClick={() => void mission()} className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-40">Open mission</button>
          </div>
          <ul className="space-y-2">
            {missions.map((row) => (
              <li key={row.id} className="rounded-2xl border border-white/10 px-3 py-2 text-sm">
                <span className="font-semibold">{row.strategyId}</span>
                <span className="mt-1 block text-white/50">Bankroll ${row.bankrollUsd} · aim ${row.aimUsd} · left today ${row.leftToday} · spent ${row.spentUsd}</span>
                <button type="button" disabled={busy === row.id} onClick={() => void release(row.id)} className="mt-2 text-xs text-white/50">Release</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
