import { Link } from "@tanstack/react-router";

const DOORS = [
  { label: "Crypto", line: "Spot", art: "/markets/crypto.jpg", to: "/invest", search: { desk: "tape" } },
  { label: "Long / short", line: "The book", art: "/markets/long.jpg", to: "/invest", search: { desk: "hl" } },
  { label: "Private", line: "Names", art: "/markets/private.jpg", to: "/invest", search: { desk: "hl", book: "private" } },
  { label: "Stocks", line: "Tokens", art: "/markets/stocks.jpg", to: "/invest", search: { desk: "xstock" } },
  { label: "Pre-IPO", line: "Private", art: "/markets/pre.jpg", to: "/invest", search: { desk: "pre" } },
  { label: "Predict", line: "Kalshi", art: "/markets/predict.jpg", to: "/invest", search: { desk: "kalshi" } },
  { label: "Polymarket", line: "Ladder", art: "/markets/poly.jpg", to: "/invest", search: { desk: "poly" } },
  { label: "Perps", line: "Margin", art: "/markets/perps.jpg", to: "/invest", search: { desk: "perps" } },
  { label: "México", line: "Pesos", art: "/markets/mexico.jpg", to: "/payments/mexico" },
  { label: "Brasil", line: "Real", art: "/markets/brasil.jpg", to: "/payments/house" },
  { label: "Metals", line: "Gold", art: "/markets/metals.jpg", to: "/invest", search: { desk: "world" } },
  { label: "Stack", line: "Rates", art: "/markets/stack.jpg", to: "/invest", search: { desk: "stack" } },
  { label: "Ideas", line: "The mark", art: "/markets/vow.jpg", to: "/ideas" },
  { label: "Cash", line: "Rails", art: "/markets/cash.jpg", to: "/payments/rails" },
  { label: "Swap", line: "SOL · USDC", art: "/markets/swap.jpg", to: "/wallet" },
] as const;

/** A picture for each market. Not a token logo. */
export function MarketMap({ title = true, seeAll = true }: { title?: boolean; seeAll?: boolean }) {
  return (
    <section>
      {title || seeAll ? (
        <div className="flex items-baseline justify-between gap-3">
          {title ? <h2 className="text-[15px] font-semibold">Markets</h2> : <span />}
          {seeAll ? (
            <Link to="/wire" className="text-[13px] text-white/50">
              See all
            </Link>
          ) : null}
        </div>
      ) : null}
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {DOORS.map((door) => (
          <Door key={door.label} door={door} />
        ))}
      </div>
    </section>
  );
}

function Door({ door }: { door: (typeof DOORS)[number] }) {
  const className = "relative flex h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-white/10 active:opacity-90";
  const body = (
    <>
      <span className="absolute inset-0 size-full bg-cover bg-center" style={{ backgroundImage: `url(${door.art}?v=4)` }} />
      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
      <span className="relative z-10 mt-auto px-2 py-1.5">
        <span className="block truncate text-[13px] font-semibold tracking-tight">{door.label}</span>
      </span>
    </>
  );
  if (door.to === "/ideas") return <Link to="/ideas" className={className}>{body}</Link>;
  if (door.to === "/payments/mexico") return <Link to="/payments/mexico" className={className}>{body}</Link>;
  if (door.to === "/payments/house") return <Link to="/payments/house" className={className}>{body}</Link>;
  if (door.to === "/payments/rails") return <Link to="/payments/rails" className={className}>{body}</Link>;
  return (
    <Link to="/invest" search={door.search} className={className}>
      {body}
    </Link>
  );
}
