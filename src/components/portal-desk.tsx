import { useEffect, useRef, useState } from "react";
import {
  createPortal,
  forgetPortal,
  openPortal,
  portalExists,
  type PortalKind,
  type PortalSession,
  type PortalView,
} from "@/lib/portal-vault";

const KINDS: { id: PortalKind; label: string }[] = [
  { id: "note", label: "Note" },
  { id: "solana", label: "Solana" },
  { id: "evm", label: "EVM" },
];

/** The portal is a vault. It lives on the Vault tab. It does not sign trades. */
export function PortalDesk() {
  const session = useRef<PortalSession | null>(null);
  const [ready, setReady] = useState(false);
  const [exists, setExists] = useState(false);
  const [view, setView] = useState<PortalView | null>(null);
  const [pass, setPass] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PortalKind>("note");
  const [note, setNote] = useState("");
  const [shown, setShown] = useState("");
  const [forget, setForget] = useState("");

  useEffect(() => {
    setExists(portalExists());
    setReady(true);
    return () => {
      session.current?.lock();
      session.current = null;
    };
  }, []);

  function lock() {
    session.current?.lock();
    session.current = null;
    setView(null);
    setShown("");
    setPass("");
    setAgain("");
    setError("");
  }

  async function create() {
    setBusy(true);
    setError("");
    try {
      const next = await createPortal(pass, again);
      session.current = next;
      setView(next.view());
      setExists(true);
      setPass("");
      setAgain("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The portal was not created.");
    } finally {
      setBusy(false);
    }
  }

  async function unlock() {
    setBusy(true);
    setError("");
    try {
      const next = await openPortal(pass);
      session.current = next;
      setView(next.view());
      setPass("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The portal did not open.");
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    const current = session.current;
    if (!current) return;
    setBusy(true);
    setError("");
    try {
      const next = await current.addVault({ name, kind, note });
      setView(next);
      setName("");
      setNote("");
      setShown("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "That vault was not added.");
    } finally {
      setBusy(false);
    }
  }

  function reveal(id: string) {
    const current = session.current;
    if (!current) return;
    setShown(current.reveal(id));
  }

  function drop() {
    if (forget.trim().toLowerCase() !== "forget") {
      setError("Type forget to remove this phone's copy.");
      return;
    }
    lock();
    forgetPortal();
    setExists(false);
    setForget("");
  }

  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <header className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-[#e6c15a] uppercase">Portal</p>
        <h1 className="mt-1 text-3xl tracking-tight">A vault inside Vault</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          This is a vault. Holdings, loans, the sleeve, pockets, and coffer can sit beside it. This one can hold more vaults. The seal is the strongest box already on the desk: X25519 and ML-KEM-1024. The passphrase is not stored. The keys stay on this phone. They do not sign a trade. The wallet you connect still does.
        </p>
      </header>

      {!ready ? <p className="text-sm text-white/45">Reading this phone.</p> : null}

      {ready && !view ? (
        <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
          <h2 className="text-lg font-semibold">{exists ? "Open the portal" : "Create the portal"}</h2>
          <p className="mt-1 text-sm text-white/50">
            {exists
              ? "The ciphertext is already on this phone. The passphrase opens it. A wrong one does not."
              : "One Solana address and one EVM address, sealed before they are written down. At least 8 characters. It is not saved."}
          </p>
          <label className="mt-3 block text-xs text-white/45">
            Passphrase
            <input
              value={pass}
              onChange={(event) => setPass(event.target.value)}
              type="password"
              autoComplete="new-password"
              className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-sm text-white outline-none"
            />
          </label>
          {!exists ? (
            <label className="mt-3 block text-xs text-white/45">
              Again
              <input
                value={again}
                onChange={(event) => setAgain(event.target.value)}
                type="password"
                autoComplete="new-password"
                className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-sm text-white outline-none"
              />
            </label>
          ) : null}
          <button
            type="button"
            disabled={busy || pass.length < 8}
            onClick={() => void (exists ? unlock() : create())}
            className="mt-3 min-h-11 w-full rounded-full bg-[#e6c15a] text-sm font-semibold text-[#101210] disabled:opacity-40"
          >
            {busy ? "Sealing…" : exists ? "Open" : "Create"}
          </button>
          {exists ? (
            <label className="mt-4 block text-xs text-white/40">
              Forget this phone's copy. Type forget. The keys are not recoverable after this.
              <input
                value={forget}
                onChange={(event) => setForget(event.target.value)}
                autoComplete="off"
                className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-sm text-white outline-none"
              />
              <button type="button" onClick={drop} className="mt-2 min-h-11 w-full rounded-full border border-white/15 text-sm text-white/70">
                Forget
              </button>
            </label>
          ) : null}
        </section>
      ) : null}

      {view ? (
        <section className="space-y-3">
          <article className="rounded-[22px] border border-[#e6c15a]/30 bg-[#10131c] p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">This vault</h2>
              <button type="button" onClick={lock} className="min-h-11 rounded-full border border-white/15 px-4 text-sm">
                Lock
              </button>
            </div>
            <p className="mt-3 text-[10px] tracking-[0.14em] text-white/40 uppercase">Solana</p>
            <p className="mt-1 break-all font-mono text-xs text-white/80">{view.solana}</p>
            <p className="mt-3 text-[10px] tracking-[0.14em] text-white/40 uppercase">EVM</p>
            <p className="mt-1 break-all font-mono text-xs text-white/80">{view.evm}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => reveal("solana")} className="min-h-11 rounded-full bg-white/10 text-xs font-semibold">
                Reveal Solana key
              </button>
              <button type="button" onClick={() => reveal("evm")} className="min-h-11 rounded-full bg-white/10 text-xs font-semibold">
                Reveal EVM key
              </button>
            </div>
          </article>

          <article className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
            <h2 className="text-lg font-semibold">Vaults in this vault</h2>
            <p className="mt-1 text-sm text-white/50">A note, another Solana key, or another EVM key. Twelve at most. Each one is sealed with the same passphrase.</p>
            {view.vaults.length === 0 ? <p className="mt-3 text-sm text-white/40">None yet.</p> : null}
            <ul className="mt-3 space-y-2">
              {view.vaults.map((row) => (
                <li key={row.id} className="rounded-xl border border-white/10 px-3 py-2">
                  <p className="text-sm font-semibold">{row.name}</p>
                  <p className="text-[10px] tracking-[0.14em] text-[#e6c15a] uppercase">{row.kind}</p>
                  {row.address ? <p className="mt-1 break-all font-mono text-[11px] text-white/70">{row.address}</p> : null}
                  {row.preview ? <p className="mt-1 text-sm text-white/70">{row.preview}</p> : null}
                  {row.kind !== "note" ? (
                    <button type="button" onClick={() => reveal(row.id)} className="mt-2 min-h-10 rounded-full bg-white/10 px-3 text-xs font-semibold">
                      Reveal key
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            <label className="mt-3 block text-xs text-white/45">
              Name
              <input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-sm text-white outline-none" />
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {KINDS.map((row) => (
                <button key={row.id} type="button" onClick={() => setKind(row.id)} className={`min-h-11 rounded-full text-xs font-semibold ${kind === row.id ? "bg-[#e6c15a] text-[#101210]" : "bg-white/10"}`}>
                  {row.label}
                </button>
              ))}
            </div>
            {kind === "note" ? (
              <label className="mt-2 block text-xs text-white/45">
                What it holds
                <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-white/10 bg-black px-3 py-2 text-sm text-white outline-none" />
              </label>
            ) : null}
            <button type="button" disabled={busy || view.vaults.length >= 12} onClick={() => void add()} className="mt-3 min-h-11 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
              {busy ? "Sealing…" : "Add a vault"}
            </button>
          </article>

          {shown ? (
            <article className="rounded-[22px] border border-white/15 bg-black p-4">
              <p className="text-sm text-white/70">This is the key. It is on this screen only. Lock wipes it. It is not sent.</p>
              <textarea readOnly value={shown} rows={4} className="mt-2 w-full break-all rounded-xl border border-white/10 bg-[#10131c] px-3 py-2 font-mono text-[11px] text-white outline-none" />
              <button type="button" onClick={() => setShown("")} className="mt-2 min-h-11 w-full rounded-full border border-white/15 text-sm">
                Hide
              </button>
            </article>
          ) : null}
        </section>
      ) : null}

      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </main>
  );
}
