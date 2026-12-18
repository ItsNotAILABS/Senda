import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { PersonSend } from "@/components/person-send";
import { WalletSend } from "@/components/wallet-send";
import { networkMap, planeOf, PLANES, routeWho, type Match } from "@/lib/network";

const TRIES = [
  ["Circle", "bridge:solana:base"],
  ["MPay", "card:mpay"],
  ["SolCard", "card:solcard"],
  ["ckUSDC", "ckUSDC"],
  ["JUP", "JUP"],
  ["Cashtag", "$alex"],
] as const;

/** One movement screen. A plane narrows the directory. A name opens the rail that can reach it. */
export function NetworkDesk() {
  const map = useMemo(() => networkMap(), []);
  const [plane, setPlane] = useState("Sign");
  const [who, setWho] = useState("");
  const [picked, setPicked] = useState("");
  const [name, setName] = useState("");
  const [usd, setUsd] = useState("25");
  const [quote, setQuote] = useState("");
  const [busy, setBusy] = useState(false);
  const matches = routeWho(who);
  const chosen = matches.find((row) => row.id === picked) || matches[0] || null;
  const shown = map.filter((row) => planeOf(row.rail) === plane);
  const about = PLANES.find((row) => row.name === plane) ?? PLANES[0];

  async function ask(row: Match) {
    if (!row.corridor) return;
    setBusy(true);
    setQuote("");
    try {
      const res = await fetch("/api/senda", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          universe: "house",
          op: "quote",
          corridor: row.corridor,
          usd: Number(usd),
          direction: "out",
          account: { ...(row.account || {}), name: name.trim() },
        }),
      });
      const body = (await res.json()) as { error?: string; quote?: { ccy?: string; local?: number; feeUsd?: number; netUsd?: number; note?: string } };
      if (!res.ok || body.error) throw new Error(body.error || "The house did not quote.");
      const q = body.quote;
      setQuote(q ? `${q.local} ${q.ccy}. Fee $${q.feeUsd}. They receive the local credit on $${q.netUsd}. ${q.note || ""}` : "Quoted.");
    } catch (error) {
      setQuote(error instanceof Error ? error.message : "The house did not quote.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-6">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Move</p>
      <h2 className="mt-1 text-3xl font-semibold tracking-tight">Where does it go?</h2>
      <p className="mt-2 max-w-xl text-sm text-white/55">One directory. Type a person, a token, a card, or a bridge. The rail that can reach them opens. Nothing here opens a second balance.</p>
      <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
        {PLANES.map((row) => (
          <button key={row.name} type="button" onClick={() => setPlane(row.name)} className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${plane === row.name ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>
            {row.name}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-white/60">{about.line}</p>
      <input
        value={who}
        onChange={(event) => {
          setWho(event.target.value);
          setPicked("");
          setQuote("");
        }}
        placeholder="Address, $cashtag, JUP, bridge:solana:base"
        className="mt-4 h-14 w-full rounded-2xl border border-white/10 bg-[#10131c] px-4 text-base outline-none"
      />
      <div className="mt-3 flex gap-2 overflow-x-auto">
        {TRIES.map(([label, value]) => (
          <button key={value} type="button" onClick={() => { setWho(value); setPicked(""); setQuote(""); }} className="h-9 shrink-0 rounded-full border border-white/10 px-3 text-xs text-white/70">
            {label}
          </button>
        ))}
      </div>
      {who.trim() && matches.length === 0 ? <p className="mt-3 text-sm text-white/50">Nothing matches. Try a Solana address, $name, JUP, card:mpay, bridge:solana:base, or ckUSDC.</p> : null}
      {matches.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {matches.map((row) => (
            <button key={row.id} type="button" onClick={() => { setPicked(row.id); setQuote(""); }} className={`h-10 rounded-full px-4 text-sm font-semibold ${chosen?.id === row.id ? "bg-[#d7e36a] text-black" : "bg-white/10"}`}>
              {row.title}
            </button>
          ))}
        </div>
      ) : null}
      {chosen ? (
        <div className="mt-4 rounded-[22px] border border-white/10 bg-[#10131c] p-4">
          <p className="text-[11px] uppercase tracking-[0.14em] text-white/40">{chosen.signs === "phantom" ? "Phantom signs" : chosen.signs === "base" ? "Sign on Base" : "Does not sign here"}</p>
          <h3 className="mt-1 text-xl font-semibold">{chosen.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-white/70">{chosen.why}</p>
          {chosen.rail === "icp" || chosen.rail === "cards" || chosen.rail === "bridge" || chosen.rail === "cli" || (chosen.rail === "phantom" && !chosen.address) ? (
            <a href={chosen.href} className="mt-4 inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">{chosen.signs ? "Open and sign" : "Open the rail"}</a>
          ) : null}
        </div>
      ) : null}
      {chosen?.rail === "phantom" && chosen.address ? (
        <div className="mt-4">
          <WalletSend presetTo={chosen.address} />
        </div>
      ) : null}
      {chosen?.rail === "person" && chosen.platform && chosen.payee ? (
        <div className="mt-4">
          <PersonSend key={`${chosen.platform}:${chosen.payee}`} startPlatform={chosen.platform} startPayee={chosen.payee} />
        </div>
      ) : null}
      {chosen?.rail === "house" && chosen.corridor ? (
        <div className="mt-4 rounded-[22px] border border-white/10 bg-[#10131c] p-4">
          <label className="block text-xs text-white/45">Name on the account</label>
          <input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
          <div className="mt-2 flex gap-2">
            <input value={usd} onChange={(event) => setUsd(event.target.value)} inputMode="decimal" aria-label="Dollars" className="h-12 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
            <button type="button" disabled={busy || name.trim().length < 2} onClick={() => void ask(chosen)} className="h-12 flex-1 rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">{busy ? "Quoting" : "Quote the house"}</button>
          </div>
          {quote ? <p className="mt-3 text-sm text-white/70">{quote}</p> : null}
          <Link to="/payments/house" className="mt-3 inline-block text-sm text-white/50 underline">Open the house rail to sign</Link>
        </div>
      ) : null}
      <ul className="mt-6 grid gap-2">
        {shown.map((row) => (
          <li key={row.id}>
            <a href={row.href} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#10131c] px-4 py-3">
              <span>
                <span className="block text-sm font-semibold">{row.title}</span>
                <span className="mt-0.5 block text-xs text-white/45">{row.reach}</span>
              </span>
              <span className="shrink-0 text-[11px] uppercase tracking-wide text-white/35">{row.signs === false ? "Read" : "Sign"}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
