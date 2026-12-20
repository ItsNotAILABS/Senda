import { useState } from "react";
import { openChain } from "@/lib/chain-desk";
import { chainKind, type AccountTape, type TxTape } from "@/lib/chain-machine";

function when(time: number | null): string {
  if (!time) return "";
  return new Date(time * 1000).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function ChainComputer() {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [account, setAccount] = useState<AccountTape | null>(null);
  const [tx, setTx] = useState<TxTape | null>(null);

  async function open(next: string) {
    const query = next.trim();
    if (!chainKind(query)) {
      setErr("Paste a Solana address or a signature. This computer only reads.");
      setAccount(null);
      setTx(null);
      return;
    }
    setBusy(true);
    setErr("");
    setQ(query);
    try {
      const row = await openChain({ data: { q: query } });
      if (row.kind === "account") {
        setAccount(row.tape);
        setTx(null);
      } else {
        setTx(row.tape);
        setAccount(null);
      }
    } catch (error) {
      setAccount(null);
      setTx(null);
      setErr(error instanceof Error ? error.message : "The chain did not answer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 text-white">
      <p className="font-mono text-[10px] tracking-[0.18em] text-white/40 uppercase">Chain computer</p>
      <h2 className="mt-1 text-xl font-semibold">Mainnet. Not for sale.</h2>
      <p className="mt-1 max-w-xl text-sm leading-relaxed text-white/50">This is the computer the agents run. An address is a file. A signature is a program. It reads the network. It does not sign.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void open(q);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Address or signature"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-full bg-[#1c1c1e] px-4 font-mono text-xs"
        />
        <button type="submit" disabled={busy} className="min-h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-50">
          {busy ? "Reading" : "Open"}
        </button>
      </form>
      {err ? <p className="mt-3 text-sm leading-relaxed text-white/70">{err}</p> : null}

      {account ? (
        <section className="mt-4 space-y-3">
          <div>
            <p className="font-mono text-lg">{account.sol} SOL</p>
            <p className="mt-1 break-all font-mono text-[11px] text-white/45">{account.address}</p>
            <p className="mt-1 text-[11px] text-white/35">Read from {account.via}. Nothing was signed.</p>
          </div>
          <div>
            <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Tokens</p>
            {!account.tokensRead ? <p className="mt-1 text-sm text-white/55">Token accounts did not answer. SOL is the read that landed.</p> : null}
            {account.tokensRead && !account.tokens.length ? <p className="mt-1 text-sm text-white/55">No token accounts.</p> : null}
            <ul className="mt-1 space-y-1">
              {account.tokens.map((token) => (
                <li key={`${token.mint}-${token.amount}`}>
                  <button type="button" onClick={() => void open(token.mint)} className="min-h-11 w-full rounded-2xl border border-white/10 px-3 py-2 text-left">
                    <span className="block text-sm">{token.ui}</span>
                    <span className="mt-0.5 block break-all font-mono text-[10px] text-white/40">{token.mint}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Recent</p>
            {!account.recent.length ? <p className="mt-1 text-sm text-white/55">No recent signatures.</p> : null}
            <ul className="mt-1 space-y-1">
              {account.recent.map((row) => (
                <li key={row.signature}>
                  <button type="button" onClick={() => void open(row.signature)} className="min-h-11 w-full rounded-2xl border border-white/10 px-3 py-2 text-left">
                    <span className="block text-sm">{row.err ? "Failed" : "Landed"}{row.time ? ` · ${when(row.time)}` : ""}</span>
                    <span className="mt-0.5 block break-all font-mono text-[10px] text-white/40">{row.signature}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {tx ? (
        <section className="mt-4 space-y-3">
          <div>
            <p className="text-lg font-semibold">{tx.found ? (tx.failed ? "Failed" : "Landed") : "Not on this node"}</p>
            {tx.found ? <p className="mt-1 text-sm text-white/70">Slot {tx.slot}. Fee {tx.feeSol} SOL.{tx.time ? ` ${when(tx.time)}.` : ""}</p> : null}
            {tx.err ? <p className="mt-1 break-all text-sm text-white/60">{tx.err}</p> : null}
            <p className="mt-1 break-all font-mono text-[11px] text-white/45">{tx.signature}</p>
            <p className="mt-1 text-[11px] text-white/35">Read from {tx.via}. Nothing was signed.</p>
          </div>
          {!tx.found ? null : (
            <>
              <div>
                <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">SOL</p>
                {!tx.sol.length ? <p className="mt-1 text-sm text-white/55">No SOL movement.</p> : null}
                <ul className="mt-1 space-y-1">
                  {tx.sol.map((row) => (
                    <li key={row.address}>
                      <button type="button" onClick={() => void open(row.address)} className="min-h-11 w-full rounded-2xl border border-white/10 px-3 py-2 text-left">
                        <span className="block font-mono text-sm">{row.sol} SOL</span>
                        <span className="mt-0.5 block break-all font-mono text-[10px] text-white/40">{row.address}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Tokens</p>
                {!tx.tokens.length ? <p className="mt-1 text-sm text-white/55">No token movement.</p> : null}
                <ul className="mt-1 space-y-1">
                  {tx.tokens.map((row) => (
                    <li key={`${row.owner}-${row.mint}-${row.delta}`}>
                      <div className="rounded-2xl border border-white/10 px-3 py-2">
                        <p className="font-mono text-sm">{row.ui}</p>
                        <button type="button" onClick={() => void open(row.mint)} className="mt-1 block min-h-11 w-full break-all text-left font-mono text-[10px] text-white/55">{row.mint}</button>
                        <button type="button" onClick={() => void open(row.owner)} className="block min-h-11 w-full break-all text-left font-mono text-[10px] text-white/40">{row.owner}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
