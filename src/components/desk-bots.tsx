import { readBook, type BotHit } from "@/lib/desk-bots";
import type { HouseListing } from "@/lib/sol-house";

/** Local read of the book on this page. It points at a name. It does not sign. */
export function DeskBots({ names, onOpen }: { names: HouseListing[]; onOpen?: (mint: string) => void }) {
  const { cheap, rich, moved } = readBook(
    names
      .filter((row) => row.venue === "prestocks")
      .map((row) => ({
        symbol: row.symbol,
        mint: row.mint,
        last: row.last,
        mark: row.mark,
        liquidity: row.liquidity,
        change24h: row.change24h,
      })),
  );
  if (!cheap && !rich && !moved) return null;
  return (
    <div className="grid gap-2 border-b border-white/10 px-3 py-2 sm:grid-cols-3">
      <Hit title="Cheap vs mark" hit={cheap} empty="Nothing 2% under, in a pool that can take it." onOpen={onOpen} />
      <Hit title="Rich vs mark" hit={rich} empty="Nothing 2% over, in a pool that can take it." onOpen={onOpen} />
      <Hit title="Day move" hit={moved} empty="No name moved 3% outside those two." onOpen={onOpen} />
    </div>
  );
}

function Hit({ title, hit, empty, onOpen }: { title: string; hit: BotHit | null; empty: string; onOpen?: (mint: string) => void }) {
  if (!hit) return <p className="rounded-2xl bg-black/20 px-3 py-2 text-xs text-white/35">{title}. {empty}</p>;
  const line = `${hit.symbol} ${hit.bps > 0 ? "+" : ""}${hit.bps.toFixed(0)} bps`;
  return (
    <button type="button" onClick={() => onOpen?.(hit.mint)} className="rounded-2xl bg-black/20 px-3 py-2 text-left">
      <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">{title}</p>
      <p className="mt-1 text-sm font-semibold">{line}</p>
      <p className="text-[11px] leading-relaxed text-white/45">{hit.line}</p>
    </button>
  );
}
