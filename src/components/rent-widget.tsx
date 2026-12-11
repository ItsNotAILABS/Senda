import { useEffect, useState } from "react";
import { shortPk } from "@/lib/senda-keys";
import { liveSolAddress, pickOwner } from "@/lib/phantom";
import {
  CLOSE_BATCH,
  asSolanaAddress,
  closeEmpty,
  formatSol,
  revokeDelegate,
  scanRent,
  type RentScan,
} from "@/lib/rent-scan";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

function solOwner(links: Array<{ kind?: string; address?: string }>): string {
  const live = asSolanaAddress(liveSolAddress());
  if (live) return live;
  const linked =
    links.find((row) => (row.kind === "phantom" || row.kind === "solana") && row.address)
      ?.address ?? "";
  const address = asSolanaAddress(linked);
  if (address) return address;
  return asSolanaAddress(pickOwner(links));
}

/** Rent locked in empty token accounts, and delegates that can still spend. */
export function RentWidget() {
  const { w } = useWallet();
  const owner = solOwner(w.links);
  const [scan, setScan] = useState<RentScan | null>(null);
  const [reading, setReading] = useState(true);
  const [closing, setClosing] = useState(false);
  const [revoking, setRevoking] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!owner) return;
    let live = true;
    setReading(true);
    scanRent(owner)
      .then((row) => {
        if (!live) return;
        setScan(row);
        setNote("");
      })
      .catch((err) => {
        if (!live) return;
        setNote(err instanceof Error ? err.message : "The accounts did not load.");
      })
      .finally(() => {
        if (live) setReading(false);
      });
    return () => {
      live = false;
    };
  }, [owner]);

  if (!owner) return null;

  const empty = scan?.empty ?? [];
  const closable = empty.filter((row) => row.closable);
  const approvals = scan?.approvals ?? [];
  const locked = empty.reduce((sum, row) => sum + Math.max(0, row.lamports), 0);
  const leftAfter = Math.max(0, closable.length - CLOSE_BATCH);
  const busy = closing || Boolean(revoking);

  async function refresh(): Promise<RentScan | null> {
    const next = await scanRent(owner);
    setScan(next);
    return next;
  }

  async function onClose() {
    if (busy || !closable.length) return;
    setClosing(true);
    setNote("Phantom has to sign. Nothing is closed yet.");
    try {
      const signature = await closeEmpty(
        owner,
        closable.map((row) => row.pubkey),
      );
      const next = await refresh();
      const left = (next?.empty ?? []).filter((row) => row.closable).length;
      setNote(
        left ? `Sent ${signature.slice(0, 8)}…. ${left} left.` : `Sent ${signature.slice(0, 8)}….`,
      );
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Did not close.");
      await refresh().catch(() => undefined);
    } finally {
      setClosing(false);
    }
  }

  async function onRevoke(pubkey: string) {
    if (busy) return;
    setRevoking(pubkey);
    setNote("Phantom has to sign. Not revoked yet.");
    try {
      const signature = await revokeDelegate(owner, pubkey);
      await refresh();
      setNote(`Sent ${signature.slice(0, 8)}….`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Did not revoke.");
    } finally {
      setRevoking("");
    }
  }

  return (
    <section className="px-4 pt-3">
      <div className="glass rounded-[28px] p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base font-semibold">Rent in empty accounts</h2>
          <button
            type="button"
            onClick={() => {
              void refresh()
                .then(() => setNote(""))
                .catch((err) =>
                  setNote(err instanceof Error ? err.message : "The accounts did not load."),
                );
            }}
            className="text-[11px] text-subtle"
          >
            {reading ? "Reading" : "Scan"}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Spendable" value={scan ? `${formatSol(scan.spendableLamports)} SOL` : "—"} />
          <Stat label="Empty" value={scan ? String(empty.length) : "—"} />
          <Stat label="Locked" value={scan ? `${formatSol(locked)} SOL` : "—"} />
        </div>
        {empty.length ? (
          <ul className="mt-3 divide-y divide-white/10">
            {empty.slice(0, CLOSE_BATCH).map((row) => (
              <li key={row.pubkey} className="flex items-baseline justify-between gap-3 py-2">
                <span className="min-w-0 truncate font-mono text-xs">
                  {shortPk(row.mint || row.pubkey)}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-xs tabular-nums">
                    {row.lamports < 0 ? "—" : `${formatSol(row.lamports)} SOL`}
                  </span>
                  {row.closable ? null : (
                    <span className="block text-[10px] text-subtle">Not closable</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        ) : scan ? (
          <p className="mt-3 text-sm text-muted">No empty accounts.</p>
        ) : (
          <p className="mt-3 text-sm text-muted">
            {reading ? "Reading accounts." : "No empty accounts."}
          </p>
        )}
        {empty.length > CLOSE_BATCH ? (
          <p className="text-[11px] text-subtle">{empty.length - CLOSE_BATCH} more</p>
        ) : null}
        {closable.length ? (
          <>
            <button
              type="button"
              onClick={() => void onClose()}
              disabled={busy}
              className="mt-3 min-h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40"
            >
              Close empty
            </button>
            <p className="mt-1.5 text-center text-[11px] text-subtle">
              {leftAfter
                ? `${CLOSE_BATCH} this signature. ${leftAfter} left.`
                : "Signature fee only. SOL comes back here after you sign."}
            </p>
          </>
        ) : null}
        {scan?.ignored ? (
          <p className="mt-2 text-xs text-muted">Ignored. Not a token program.</p>
        ) : null}

        <div className="mt-4 border-t border-white/10 pt-3">
          <h3 className="text-sm font-semibold">Approvals</h3>
          {approvals.length ? (
            <ul className="mt-1 divide-y divide-white/10">
              {approvals.map((row) => (
                <li
                  key={`${row.pubkey}-${row.delegate}`}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-xs">
                      {row.delegate ? shortPk(row.delegate) : "Delegate"}
                    </span>
                    <span className="block truncate text-[11px] text-subtle">
                      {shortPk(row.mint)} · can spend
                    </span>
                  </span>
                  {row.revocable ? (
                    <button
                      type="button"
                      onClick={() => void onRevoke(row.pubkey)}
                      disabled={busy}
                      className="min-h-9 shrink-0 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40"
                    >
                      {revoking === row.pubkey ? "Signing" : "Revoke"}
                    </button>
                  ) : (
                    <span className="text-[10px] text-subtle">Not yours</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">
              {scan ? "No approvals." : reading ? "Reading accounts." : "No approvals."}
            </p>
          )}
        </div>
        {note ? <p className="mt-3 break-words text-xs text-muted">{note}</p> : null}
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] tracking-[0.14em] text-subtle uppercase">{label}</p>
      <p className="truncate font-mono text-sm tabular-nums">{value}</p>
    </div>
  );
}
