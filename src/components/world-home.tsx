import { Link, useNavigate } from "@tanstack/react-router";

/** Official cNGN SPL mint. WrappedCBDC publishes this on docs.cngn.co. */
const CNGN = "3jiqwBQVRC5zRwHyqvnkQurebJ5RNxg3F5fXMwaxgkv8";

export const PLACES = [
  { id: "nigeria", name: "Nigeria", flag: "🇳🇬", line: "Send, cNGN, cash" },
  { id: "africa", name: "Africa", flag: "🌍", line: "Ghana, Kenya, South Africa" },
  { id: "americas", name: "Americas", flag: "🌎", line: "Mexico, Brazil, US, Canada" },
  { id: "europe", name: "Europe", flag: "🇪🇺", line: "Pounds, euros, Revolut" },
  { id: "asia", name: "Asia", flag: "🌏", line: "Philippines, India, Indonesia" },
  { id: "cash", name: "Cash", flag: "💵", line: "Pickup when they pay it" },
] as const;

export type PlaceId = (typeof PLACES)[number]["id"];

type Door = { title: string; line: string; to?: string; cngn?: boolean; off?: boolean };

const NIGERIA: Door[] = [
  { title: "Send", line: "USDC to a Solana wallet. OPay is not required on their side.", to: "/payments" },
  { title: "Request", line: "A link they open. They pay you in USDC.", to: "/payments/request" },
  { title: "cNGN", line: "Swap into the naira token, then send it. Not a bank credit.", cngn: true },
  { title: "Cash", line: "MoneyGram pickup. A reference is not naira in the hand.", to: "/payments/payouts" },
  { title: "Add", line: "A card, a bank, or USDC already on Solana.", to: "/payments/add" },
  { title: "Card", line: "A number for a store, from this balance.", to: "/cards" },
  { title: "Save", line: "Park it. It is not in a trade.", to: "/vault" },
  { title: "Shop", line: "A page that takes the payment.", to: "/work" },
];

const LOCAL: Door[] = [
  { title: "OPay", line: "Takes a NIP transfer. Senda sends USDC to a wallet. A naira credit into OPay is not connected.", off: true },
  { title: "PalmPay", line: "Same door as OPay. No NIP key, so it does not land as naira in PalmPay.", off: true },
  { title: "Kuda", line: "A Kuda account number is a bank credit. That payout is not connected.", off: true },
  { title: "Moniepoint", line: "A Moniepoint account is a bank credit. That payout is not connected.", off: true },
];

const REST: Record<Exclude<PlaceId, "nigeria">, Door[]> = {
  africa: [
    { title: "Send USDC", line: "Works in Ghana, Kenya, and South Africa the same way.", to: "/payments" },
    { title: "Ghana MoMo", line: "MTN MoMo is not connected.", off: true },
    { title: "Kenya M-Pesa", line: "M-Pesa is not connected.", off: true },
    { title: "South Africa", line: "An EFT is not connected. USDC is.", to: "/payments" },
    { title: "Cash", line: "MoneyGram, where they have a location.", to: "/payments/payouts" },
  ],
  americas: [
    { title: "Send USDC", line: "Any Solana address.", to: "/payments" },
    { title: "Mexico", line: "Read in pesos. SPEI stays in their bank.", to: "/payments/mexico" },
    { title: "Brazil and the Andes", line: "You sign USDC. Pix is not connected.", to: "/payments/house" },
    { title: "Canada", line: "Interac is not connected.", off: true },
    { title: "Cash", line: "A pickup reference.", to: "/payments/payouts" },
  ],
  europe: [
    { title: "Send USDC", line: "Any Solana address.", to: "/payments" },
    { title: "Revolut", line: "Fund or withdraw on the link they already run.", to: "/revolut" },
    { title: "Euros on the screen", line: "The coins do not change.", to: "/payments/exchange" },
    { title: "SEPA", line: "A euro bank credit is not connected.", off: true },
  ],
  asia: [
    { title: "Send USDC", line: "Any Solana address.", to: "/payments" },
    { title: "Philippines", line: "GCash and Maya are not connected.", off: true },
    { title: "India", line: "UPI is not connected.", off: true },
    { title: "Indonesia", line: "A local e-wallet payout is not connected.", off: true },
  ],
  cash: [
    { title: "MoneyGram", line: "A pickup reference. Cash when they pay it out.", to: "/payments/payouts" },
    { title: "The map", line: "Which rail is in the code, and which one is only named.", to: "/liquify" },
  ],
};

function Tile({ door, onCngn }: { door: Door; onCngn: () => void }) {
  const cls = "flex w-full items-center gap-3 border-b border-white/8 py-3.5 text-left";
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-white">{door.title}</span>
        <span className="mt-0.5 block text-[12px] text-white/40">{door.line}</span>
      </span>
      <span className="text-white/30">{door.off ? "" : "›"}</span>
    </>
  );
  if (door.cngn) {
    return (
      <button type="button" onClick={onCngn} className={`${cls} w-full`}>
        {body}
      </button>
    );
  }
  if (door.off || !door.to) return <div className={`${cls} opacity-70`}>{body}</div>;
  return (
    <Link to={door.to} className={cls}>
      {body}
    </Link>
  );
}

export function WorldHome() {
  return (
    <main className="min-h-full bg-black px-4 pt-3 pb-8">
      <p className="text-[13px] text-white/40">Send</p>
      <h1 className="mt-1 text-[34px] leading-none font-semibold tracking-tight">World</h1>
      <Link to="/esim" className="mt-5 flex items-center gap-3 border-b border-white/8 py-3.5">
        <span className="grid size-9 place-items-center rounded-xl bg-[#141414] text-base">▣</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold">eSIM</span>
          <span className="block text-[12px] text-white/40">Data for the country</span>
        </span>
        <span className="text-white/30">›</span>
      </Link>
      <ul>
        {PLACES.map((place) => (
          <li key={place.id}>
            <Link to="/world/$place" params={{ place: place.id }} className="flex items-center gap-3 border-b border-white/8 py-3.5">
              <span className="grid size-9 place-items-center rounded-xl bg-[#141414] text-base" aria-hidden>{place.flag}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold">{place.name}</span>
                <span className="block text-[12px] text-white/40">{place.line}</span>
              </span>
              <span className="text-white/30">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

export function WorldPlace({ place }: { place: string }) {
  const known = PLACES.find((row) => row.id === place);
  const navigate = useNavigate();
  const openCngn = () => {
    try {
      sessionStorage.setItem("senda.swap.recv", CNGN);
    } catch {
      /* private mode still opens Swap */
    }
    void navigate({ to: "/wallet" });
  };
  if (!known) {
    return (
      <main className="px-3 py-6">
        <p className="text-sm text-white/55">That place is not on the map.</p>
        <Link to="/world" className="mt-3 inline-block text-sm text-white">World</Link>
      </main>
    );
  }
  const doors = place === "nigeria" ? NIGERIA : REST[place as Exclude<PlaceId, "nigeria">];
  return (
    <main className="min-h-full bg-black px-4 pt-3 pb-8">
      <Link to="/world" className="text-[13px] text-white/40">World</Link>
      <h1 className="mt-1 text-[34px] leading-none font-semibold tracking-tight">{known.name}</h1>
      <ul className="mt-4">
        {doors.map((door) => (
          <li key={door.title}>
            <Tile door={door} onCngn={openCngn} />
          </li>
        ))}
      </ul>
      {place === "nigeria" ? (
        <section className="space-y-2">
          <p className="px-1 pt-4 text-[13px] text-white/40">Local apps</p>
          <ul>
            {LOCAL.map((door) => (
              <li key={door.title}>
                <Tile door={door} onCngn={openCngn} />
              </li>
            ))}
          </ul>
          <p className="px-1 text-[11px] leading-relaxed text-white/30">Airtime, data, and electricity need a biller. That key is not on. cNGN mint {CNGN.slice(0, 4)}…{CNGN.slice(-4)}.</p>
        </section>
      ) : null}
    </main>
  );
}
