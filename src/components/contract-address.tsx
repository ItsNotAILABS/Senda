import { toast } from "sonner";
import type { Capsule } from "@/lib/capsule";

/** The contract row. One place. The token page and the buy both read the same capsule. */
export function ContractAddress({ cap }: { cap: Capsule }) {
  return (
    <div className="rounded-2xl bg-[#141414] px-3 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">Contract</p>
        <a href={cap.solscan} target="_blank" rel="noreferrer" className="text-[12px] font-semibold text-[#d6ff4a]">
          Solscan
        </a>
      </div>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(cap.mint).then(() => toast.success("Contract copied")).catch(() => toast.error("Could not copy that address."))}
        className="mt-1 block w-full truncate text-left font-mono text-[12px]"
      >
        {cap.mint}
      </button>
      <p className="mt-1 text-[12px] text-white/45">
        Solana{cap.tokenProgramName ? ` · ${cap.tokenProgramName}` : ""}
        {cap.quoteMs != null ? ` · quote ${cap.quoteMs} ms` : ""}
        {cap.settle ? " · one signature settles both legs" : ""}
      </p>
    </div>
  );
}
