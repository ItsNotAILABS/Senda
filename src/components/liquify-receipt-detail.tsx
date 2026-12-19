import type {Receipt} from "@/lib/liquify-receipt-observer.server";

export function LiquifyReceiptDetail({receipt}:{receipt:Receipt}){
 return <div className="mt-4 rounded-xl border border-white/15 p-3 text-xs">
      <p className="font-semibold">Solana {receipt.network} · {receipt.status.toUpperCase()}</p>
      <p className="mt-1 break-all font-mono">{receipt.signature}</p>
      <p className="mt-1 text-white/60">Slot {receipt.slot??"pending"} · Provider: {receipt.providerState} · Quote {receipt.quotedOutputRaw} raw output (indicative)</p>
      <p className="mt-2 text-white/65">Wallet output minimum: {receipt.minimumOutputRaw??"not specified"} raw units</p>
      {receipt.settlement.state!=="unavailable"?<p className={receipt.settlement.state==="below-minimum"?"mt-2 text-amber-200":"mt-2 text-cyan-200"}>
        Observed net SPL tokens: {receipt.settlement.inputSpentRaw??"unknown"} spent · {receipt.settlement.outputReceivedRaw??"unknown"} received · {receipt.settlement.state}
      </p>:<p className="mt-2 text-amber-200">Exact token settlement not yet independently verified. {receipt.settlement.reason}</p>}
      <p className="mt-2 text-amber-200">{receipt.warning}</p>
      <a href={receipt.explorer} target="_blank" rel="noreferrer" className="mt-2 inline-block underline text-cyan-200">View transaction on Solscan</a>
    </div>;
}
