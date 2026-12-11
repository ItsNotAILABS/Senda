import { FIELD_CARDS } from "@/lib/card-field";

/** Every card on the sheet, in the fund desk. A lane is a chain this wallet can already sign. */
export function CardFieldSheet({ onPick }: { onPick?: (id: string) => void }) {
  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.14em] text-white/45 uppercase">Field sheet</p>
      <h2 className="mt-1 text-lg font-semibold">Their card. Our send.</h2>
      <p className="mt-2 max-w-2xl text-sm text-white/55">
        Same fund desk as Jupiter and Rain. You paste the address that app is showing. Solana is signed here. Ethereum, Base, and BNB are signed by the same wallet on those networks. A card with no named chain does not get a guess. The fee on the sheet is theirs.
      </p>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {FIELD_CARDS.map((row) => (
          <article key={row.id} className="rounded-2xl border border-white/10 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{row.name}</h3>
                <p className="text-xs text-white/45">{row.network} · {row.kyc}</p>
              </div>
              <span className={`rounded-full px-2 py-1 text-[11px] ${row.lanes.length ? "bg-[#d7e36a] text-black" : "bg-white/10 text-white/60"}`}>
                {row.lanes.length ? row.lanes.map((lane) => `${lane.asset} · ${lane.chain}`).join("  ") : "No send"}
              </span>
            </div>
            <p className="mt-3 text-sm text-white/70">{row.fees}</p>
            <p className="mt-2 text-sm text-white/45">{row.closed || row.warning}</p>
            {onPick ? (
              <button type="button" onClick={() => onPick(row.id)} className="mt-3 h-10 rounded-full bg-white px-4 text-sm font-semibold text-black">
                {row.lanes.length ? `Fund ${row.name}` : `Why ${row.name} stays closed`}
              </button>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
