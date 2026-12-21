import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type PointerEvent as PointerEvt } from "react";
import { cardFaces, saveFace, type CardFace } from "@/lib/card-skin";
import { cn } from "@/lib/utils";

const ORDER_KEY = "senda.market.order";

type Door = { id: string; label: string; line: string; art: string; to: string; search?: Record<string, string> };

const DOORS: Door[] = [
  { id: "slip", label: "Slip", line: "Payslip", art: "/markets/cash.jpg", to: "/payments/slip" },
  { id: "crypto", label: "Crypto", line: "Spot", art: "/markets/crypto.jpg", to: "/invest", search: { desk: "tape" } },
  { id: "long", label: "Long / short", line: "The book", art: "/markets/long.jpg", to: "/invest", search: { desk: "hl" } },
  { id: "private", label: "Private", line: "Names", art: "/markets/private.jpg", to: "/invest", search: { desk: "hl", book: "private" } },
  { id: "stocks", label: "Stocks", line: "Tokens", art: "/markets/stocks.jpg", to: "/invest", search: { desk: "xstock" } },
  { id: "pre", label: "Pre-IPO", line: "Private", art: "/markets/pre.jpg", to: "/invest", search: { desk: "pre" } },
  { id: "predict", label: "Predict", line: "Kalshi", art: "/markets/predict.jpg", to: "/invest", search: { desk: "kalshi" } },
  { id: "poly", label: "Polymarket", line: "Ladder", art: "/markets/poly.jpg", to: "/invest", search: { desk: "poly" } },
  { id: "perps", label: "Perps", line: "Margin", art: "/markets/perps.jpg", to: "/invest", search: { desk: "perps" } },
  { id: "mexico", label: "México", line: "Pesos", art: "/markets/mexico.jpg", to: "/payments/mexico" },
  { id: "brasil", label: "Brasil", line: "Real", art: "/markets/brasil.jpg", to: "/payments/house" },
  { id: "metals", label: "Metals", line: "Gold", art: "/markets/metals.jpg", to: "/invest", search: { desk: "world" } },
  { id: "stack", label: "Stack", line: "Rates", art: "/markets/stack.jpg", to: "/invest", search: { desk: "stack" } },
  { id: "ideas", label: "Ideas", line: "The mark", art: "/markets/vow.jpg", to: "/ideas" },
  { id: "cash", label: "Cash", line: "Rails", art: "/markets/cash.jpg", to: "/payments/rails" },
  { id: "swap", label: "Swap", line: "SOL · USDC", art: "/markets/swap.jpg", to: "/wallet" },
];

function readOrder(): string[] {
  if (typeof window === "undefined") return DOORS.map((row) => row.id);
  try {
    const raw = JSON.parse(window.localStorage.getItem(ORDER_KEY) || "") as unknown;
    const known = Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
    if (!known.length) return DOORS.map((row) => row.id);
    const fresh = DOORS.map((row) => row.id).filter((id) => !known.includes(id));
    return [...fresh, ...known].slice(0, 24);
  } catch {
    /* the full row */
  }
  return DOORS.map((row) => row.id);
}

/** A picture for each market. On the phone row, hold a card to move it, remove it, or add one. */
export function MarketMap({ title = true, seeAll = true, arrange = false }: { title?: boolean; seeAll?: boolean; arrange?: boolean }) {
  const [order, setOrder] = useState<string[]>(() => DOORS.map((row) => row.id));
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [made, setMade] = useState<CardFace[]>([]);
  const hold = useRef(0);
  const drag = useRef("");
  useEffect(() => {
    setOrder(readOrder());
    setMade(cardFaces());
    const sync = () => setMade(cardFaces());
    window.addEventListener("senda-card-skin", sync);
    return () => window.removeEventListener("senda-card-skin", sync);
  }, []);
  const catalog = [
    ...DOORS,
    ...made.filter((row) => !DOORS.some((door) => door.id === row.id)).map((row) => ({
      id: row.id,
      label: row.name,
      line: "Added",
      art: row.src,
      to: row.href && row.href.startsWith("/") ? row.href : "/invest",
    })),
  ];
  function keep(next: string[]) {
    setOrder(next);
    window.localStorage.setItem(ORDER_KEY, JSON.stringify(next));
  }
  function press(id: string) {
    if (!arrange) return;
    window.clearTimeout(hold.current);
    if (edit) {
      drag.current = id;
      return;
    }
    hold.current = window.setTimeout(() => setEdit(true), 420);
  }
  function move(event: PointerEvt) {
    const from = drag.current;
    if (!edit || !from) return;
    const over = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-door]")?.getAttribute("data-door") || "";
    if (!over || over === from) return;
    const next = order.slice();
    const a = next.indexOf(from);
    const b = next.indexOf(over);
    if (a < 0 || b < 0) return;
    next.splice(a, 1);
    next.splice(b, 0, from);
    keep(next);
  }
  const locked = typeof window !== "undefined" && window.localStorage.getItem(ORDER_KEY) != null;
  const ids = locked ? order : [...DOORS.map((row) => row.id), ...made.map((row) => row.id).filter((id) => !DOORS.some((door) => door.id === id))];
  const shown = ids.map((id) => catalog.find((row) => row.id === id)).filter((row): row is Door => !!row);
  const hidden = catalog.filter((row) => !order.includes(row.id));
  return (
    <section>
      {title || seeAll ? (
        <div className="flex items-baseline justify-between gap-3">
          {title ? <h2 className="text-[15px] font-semibold">Markets</h2> : <span />}
          {edit ? (
            <button type="button" onClick={() => { setEdit(false); setAdding(false); }} className="text-[13px] font-semibold text-[#d6ff4a]">Done</button>
          ) : seeAll ? (
            <Link to="/wire" className="text-[13px] text-white/50">See all</Link>
          ) : null}
        </div>
      ) : null}
      <div
        className="mt-2 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onPointerMove={move}
        onPointerUp={() => { drag.current = ""; window.clearTimeout(hold.current); }}
        onPointerCancel={() => { drag.current = ""; window.clearTimeout(hold.current); }}
      >
        {shown.map((door) => (
          <Door key={door.id} door={door} edit={edit} onPress={() => press(door.id)} onRemove={() => keep(order.filter((id) => id !== door.id))} />
        ))}
        {edit ? (
          <button type="button" onClick={() => setAdding((v) => !v)} className="grid h-[78px] w-[78px] shrink-0 place-items-center rounded-2xl bg-white/5 text-2xl text-white/50 ring-1 ring-white/10">+</button>
        ) : null}
      </div>
      {adding ? (
        <div className="mt-2 flex gap-1.5 overflow-x-auto">
          {hidden.map((row) => (
            <button key={row.id} type="button" onClick={() => keep([...order, row.id])} className="h-8 shrink-0 rounded-full bg-white/10 px-3 text-[12px]">{row.label}</button>
          ))}
          <AddCard onAdd={(face) => { saveFace(face); keep([...order, face.id]); setAdding(false); }} />
        </div>
      ) : null}
    </section>
  );
}

function AddCard({ onAdd }: { onAdd: (face: CardFace) => void }) {
  const [name, setName] = useState("");
  return (
    <label className="grid h-8 shrink-0 cursor-pointer place-items-center rounded-full bg-white px-3 text-[12px] font-semibold text-black">
      Upload
      <input
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          void createImageBitmap(file).then((bmp) => {
            const scale = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bmp.width * scale));
            canvas.height = Math.max(1, Math.round(bmp.height * scale));
            canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
            const src = canvas.toDataURL("image/jpeg", 0.7);
            if (src.length > 280_000) return;
            onAdd({ id: crypto.randomUUID(), name: (name || file.name.replace(/\.[^.]+$/, "")).slice(0, 18) || "Card", src, href: "/invest" });
          }).catch(() => undefined);
        }}
      />
    </label>
  );
}

function Door({ door, edit, onPress, onRemove }: { door: Door; edit: boolean; onPress: () => void; onRemove: () => void }) {
  const className = cn("relative flex h-[78px] w-[112px] shrink-0 overflow-hidden rounded-2xl", edit && "senda-jiggle");
  const body = (
    <>
      {edit ? (
        <button type="button" aria-label={`Remove ${door.label}`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.preventDefault(); event.stopPropagation(); onRemove(); }} className="absolute top-1 right-1 z-20 grid size-5 place-items-center rounded-full bg-black/80 text-[11px] text-white">×</button>
      ) : null}
      <span className="absolute inset-0 size-full bg-cover bg-center" style={{ backgroundImage: `url(${door.art}${door.art.startsWith("/") ? "?v=4" : ""})` }} />
      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <span className="relative z-10 mt-auto px-2 py-1.5">
        <span className="block truncate text-[12px] font-semibold tracking-tight">{door.label}</span>
      </span>
    </>
  );
  if (edit) {
    return (
      <div data-door={door.id} onPointerDown={onPress} onContextMenu={(event) => event.preventDefault()} className={className}>
        {body}
      </div>
    );
  }
  const open = (
    <span data-door={door.id} onPointerDown={onPress} onContextMenu={(event) => { event.preventDefault(); onPress(); }} className={className}>
      {body}
    </span>
  );
  if (door.to === "/invest") {
    return (
      <Link to="/invest" search={door.search} className="shrink-0">
        {open}
      </Link>
    );
  }
  return <Link to={door.to} className="shrink-0">{open}</Link>;
}
