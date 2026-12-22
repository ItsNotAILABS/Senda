import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  cofferLaunchAuthority,
  cofferLaunchCloseBuffer,
  cofferLaunchJournal,
  cofferLaunchReconcile,
} from "@/lib/coffer-launch";
import type { LaunchJournalEntry, LaunchNetwork } from "@/lib/coffer-launch-core";

/** Compact program launch & authority panel backed by Coffer. Keys never leave Coffer. */
export function CofferLaunchPanel() {
  const [network, setNetwork] = useState<LaunchNetwork>("devnet");
  const [walletId, setWalletId] = useState("kiln-deploy");
  const [walletAddress, setWalletAddress] = useState("");
  const [programId, setProgramId] = useState("");
  const [newAuthority, setNewAuthority] = useState("");
  const [bufferAddress, setBufferAddress] = useState("");
  const [mainnetConfirm, setMainnetConfirm] = useState("");
  const [journal, setJournal] = useState<LaunchJournalEntry[]>([]);
  const [busy, setBusy] = useState<string>("");

  const refreshJournal = () => {
    cofferLaunchJournal()
      .then((rows) => setJournal(rows))
      .catch(() => setJournal([]));
  };

  useEffect(() => {
    refreshJournal();
  }, []);

  async function onTransferAuthority() {
    if (!walletAddress || !programId || !newAuthority) {
      toast.error("Wallet address, program ID, and new authority are required.");
      return;
    }
    const opId = `auth_${Date.now().toString(36)}`;
    setBusy("authority");
    try {
      const receipt = await cofferLaunchAuthority({
        data: {
          walletId,
          walletAddress,
          operationId: opId,
          programId,
          newAuthority,
          network,
          confirmMainnetDeploy: network === "mainnet-beta" ? mainnetConfirm : undefined,
        },
      });
      toast.success(`Authority updated: ${receipt.signature.slice(0, 12)}...`);
      refreshJournal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authority update refused.");
    } finally {
      setBusy("");
    }
  }

  async function onCloseBuffer() {
    if (!walletAddress || !bufferAddress) {
      toast.error("Wallet address and buffer address are required.");
      return;
    }
    const opId = `close_${Date.now().toString(36)}`;
    setBusy("close");
    try {
      const receipt = await cofferLaunchCloseBuffer({
        data: {
          walletId,
          walletAddress,
          operationId: opId,
          bufferAddress,
          network,
          confirmMainnetDeploy: network === "mainnet-beta" ? mainnetConfirm : undefined,
        },
      });
      toast.success(`Buffer closed: ${receipt.signature.slice(0, 12)}...`);
      refreshJournal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Close buffer refused.");
    } finally {
      setBusy("");
    }
  }

  async function onReconcile(entry: LaunchJournalEntry) {
    setBusy(entry.operationId);
    try {
      const status = await cofferLaunchReconcile({
        data: { walletId: entry.walletId, operationId: entry.operationId, network: entry.network },
      });
      toast.success(`Reconciled ${entry.operationId}: ${status.state}`);
      refreshJournal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reconcile failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="glass-dark rounded-[22px] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Program Launch (Coffer)</p>
          <h2 className="text-lg font-semibold">Deploy, authority &amp; buffer controls</h2>
        </div>
        <div className="flex gap-1 rounded-full bg-black/40 p-1 text-xs">
          {(["devnet", "mainnet-beta"] as const).map((net) => (
            <button
              key={net}
              type="button"
              onClick={() => setNetwork(net)}
              className={`rounded-full px-3 py-1 ${network === net ? "bg-white/15 text-white" : "text-white/45"}`}
            >
              {net}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-white/50">
        Signing happens server-side inside Coffer. Senda journals every launch before broadcast, enforces spend caps, and defaults to devnet.
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        <input
          value={walletId}
          onChange={(e) => setWalletId(e.target.value)}
          placeholder="Coffer wallet ID (e.g. kiln-deploy)"
          className="rounded-xl bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/30"
        />
        <input
          value={walletAddress}
          onChange={(e) => setWalletAddress(e.target.value)}
          placeholder="Pinned Coffer wallet public address"
          className="rounded-xl bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/30"
        />
      </div>

      {network === "mainnet-beta" && (
        <input
          value={mainnetConfirm}
          onChange={(e) => setMainnetConfirm(e.target.value)}
          placeholder="Mainnet confirmation: mainnet-beta:<opId>:<walletAddress>"
          className="w-full rounded-xl border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-100 placeholder:text-amber-200/40"
        />
      )}

      <div className="grid gap-2 sm:grid-cols-3">
        <input
          value={programId}
          onChange={(e) => setProgramId(e.target.value)}
          placeholder="Program ID"
          className="rounded-xl bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/30"
        />
        <input
          value={newAuthority}
          onChange={(e) => setNewAuthority(e.target.value)}
          placeholder="New upgrade authority (e.g. Squads multisig)"
          className="rounded-xl bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/30"
        />
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={onTransferAuthority}
          className="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium hover:bg-white/15 disabled:opacity-40"
        >
          {busy === "authority" ? "Transferring..." : "Transfer authority"}
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <input
          value={bufferAddress}
          onChange={(e) => setBufferAddress(e.target.value)}
          placeholder="Abandoned buffer address"
          className="rounded-xl bg-black/30 px-3 py-2 text-xs text-white placeholder:text-white/30 sm:col-span-2"
        />
        <button
          type="button"
          disabled={Boolean(busy)}
          onClick={onCloseBuffer}
          className="rounded-xl bg-white/10 px-3 py-2 text-xs font-medium hover:bg-white/15 disabled:opacity-40"
        >
          {busy === "close" ? "Closing..." : "Close buffer"}
        </button>
      </div>

      {journal.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <p className="text-[10px] tracking-[0.12em] text-white/40 uppercase">Recent launch journal</p>
          {journal.slice(0, 5).map((entry) => (
            <div key={entry.operationId} className="flex items-center justify-between gap-2 rounded-xl bg-black/30 px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {entry.action} · {entry.network} · <span className="text-white/60">{entry.state}</span>
                </p>
                <p className="truncate text-[11px] text-white/45">
                  {entry.operationId} {entry.signature ? `· ${entry.signature.slice(0, 14)}...` : ""}
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => onReconcile(entry)}
                className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white/15"
              >
                Reconcile
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
