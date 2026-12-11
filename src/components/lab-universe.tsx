import { useEffect, useState } from "react";
import { toast } from "sonner";
import { holdingsOf, printScan, scanUniverse, tokenOf, type SnapHolding, type SnapToken } from "@/lib/lab-universe";
import { loadLabUniverse } from "@/lib/lab-universe-fns";
import { connectPhantom, readChain } from "@/lib/phantom";

/** The lab screen. One snapshot, then the same filter the Python names. */
export function LabUniverse() {
  const [text, setText] = useState("Reading Jupiter's top-traded book.");
  const [rows, setRows] = useState<SnapToken[]>([]);
  const [busy, setBusy] = useState(false);

  function paint(book: SnapToken[], held: SnapHolding[]) {
    const mine = holdingsOf(book, held);
    setText(printScan(scanUniverse(book), mine.length, tokenOf(book, "SOL")));
  }

  useEffect(() => {
    let on = true;
    loadLabUniverse()
      .then((book) => {
        if (!on) return;
        setRows(book);
        paint(book, []);
      })
      .catch(() => on && setText("Jupiter did not return the book. Nothing was scanned."));
    return () => {
      on = false;
    };
  }, []);

  async function readWallet() {
    setBusy(true);
    try {
      const owner = await connectPhantom();
      const chain = await readChain(owner);
      const held: SnapHolding[] = [
        { symbol: "SOL", mint: "So11111111111111111111111111111111111111112", ui: chain.sol },
        ...chain.tokens.map((row) => ({ symbol: row.symbol, mint: row.mint, ui: row.ui })),
      ];
      paint(rows, held);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The wallet was not read.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-4 mt-4 rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Snapshot</p>
      <h2 className="mt-1 text-xl font-semibold">The book the lab scans</h2>
      <p className="mt-2 max-w-2xl text-sm text-white/55">
        This is Jupiter's top-traded 100, not every mint. Volume is buy plus sell over 24 hours. The filter is the one in the Python screen: over $1M, then change from high to low. tokens(), token('SOL'), and holdings() read this same list. A holding counts only when its mint is in the snapshot.
      </p>
      <pre className="mt-4 overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-white/80">{text}</pre>
      <button type="button" disabled={busy || rows.length === 0} onClick={() => void readWallet()} className="mt-3 h-10 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
        {busy ? "Reading the wallet" : "Count this wallet in the snapshot"}
      </button>
    </section>
  );
}
