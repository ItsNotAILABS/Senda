import { useState } from "react";
import { toast } from "sonner";
import { payHandle, type HandleKind } from "@/lib/handle-pay";
import { connectPhantom } from "@/lib/phantom";
import { cn } from "@/lib/utils";

const KINDS: { id: HandleKind; label: string }[] = [
  { id: "x", label: "X" },
  { id: "discord", label: "Discord" },
  { id: "telegram", label: "Telegram" },
  { id: "name", label: ".sol" },
];

export function HandleSend({ owner }: { owner: string }) {
  const [kind, setKind] = useState<HandleKind>("x");
  const [handle, setHandle] = useState("");
  const [usd, setUsd] = useState("10");
  const [busy, setBusy] = useState(false);

  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Handle</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight">Send to a handle.</h2>
      <p className="mt-1 text-sm text-white/55">USDC goes to the Solana address registered for that name. You sign. They receive it.</p>
      <div className="mt-3 flex gap-1">
        {KINDS.map((row) => (
          <button key={row.id} type="button" onClick={() => setKind(row.id)} className={cn("h-10 flex-1 rounded-full text-xs font-semibold", kind === row.id ? "bg-white text-black" : "border border-white/15 text-white/70")}>
            {row.label}
          </button>
        ))}
      </div>
      <input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder={kind === "name" ? "name.sol" : "@handle"} className="mt-3 h-12 w-full rounded-2xl bg-black/30 px-4 text-sm outline-none" />
      <input inputMode="decimal" value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="USDC" className="mt-2 h-12 w-full rounded-2xl bg-black/30 px-4 font-mono text-lg outline-none" />
      <button
        type="button"
        disabled={busy || handle.trim().length < 2 || !(Number(usd) > 0)}
        onClick={() => {
          setBusy(true);
          void (async () => {
            try {
              const who = owner || (await connectPhantom());
              const done = await payHandle({ owner: who, kind, handle, usd: Number(usd) });
              toast.success(`Sent. ${done.signature.slice(0, 8)}…`);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "The send did not sign.");
            } finally {
              setBusy(false);
            }
          })();
        }}
        className="mt-3 h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-black disabled:opacity-40"
      >
        {busy ? "Waiting on the wallet" : "Send USDC"}
      </button>
    </div>
  );
}
