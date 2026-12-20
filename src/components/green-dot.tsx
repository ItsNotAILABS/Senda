import { useEffect, useState } from "react";
import { greenDotStores, type GreenStore } from "@/lib/green-dot";

const LOCK = "senda.greendot.lock.v1";
const HOLD_MS = 30 * 60 * 1000;

type Lock = { name: string; line: string; until: number; lat: number | null; lng: number | null };

const STEPS = [
  ["Unlock nearby locations", "Dallas, Arlington, or wherever you are. The stores are the ones that take Green Dot cash."],
  ["Tap a store", "That store stays open on this phone for 30 minutes. Then it locks."],
  ["Hand the cash to the cashier", "Deposit from $20 to $500. The fee is the store’s."],
  ["The cash posts when Green Dot does", "This phone does not add the amount."],
];

const PLACES = [
  { id: "near", label: "Near me" },
  { id: "Dallas, Texas", label: "Dallas" },
  { id: "Arlington, Texas", label: "Arlington" },
  { id: "dfw", label: "Dallas & Arlington" },
];

function readLock(): Lock | null {
  if (typeof window === "undefined") return null;
  try {
    const row = JSON.parse(window.sessionStorage.getItem(LOCK) || "") as Lock;
    if (!row || typeof row.until !== "number" || row.until <= Date.now()) return null;
    if (!row.name || !row.line) return null;
    return row;
  } catch {
    return null;
  }
}

export function GreenDotPlate() {
  const [stores, setStores] = useState<GreenStore[]>([]);
  const [from, setFrom] = useState<"greendot" | "map" | "">("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState("dfw");
  const [city, setCity] = useState("");
  const [lock, setLock] = useState<Lock | null>(null);
  const [left, setLeft] = useState("");

  useEffect(() => {
    setLock(readLock());
  }, []);

  useEffect(() => {
    if (!lock) return;
    const tick = () => {
      const ms = lock.until - Date.now();
      if (ms <= 0) {
        window.sessionStorage.removeItem(LOCK);
        setLock(null);
        setLeft("");
        return;
      }
      const m = Math.floor(ms / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      setLeft(`${m}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [lock]);

  function load(next: string, coords?: { lat: number; lng: number }) {
    setBusy(true);
    setErr("");
    setPlace(next);
    void greenDotStores({ data: coords ? { lat: coords.lat, lng: coords.lng } : { place: next } })
      .then((row) => {
        if (!row.ok) {
          setStores([]);
          setErr(row.error);
          return;
        }
        setStores(row.stores);
        setFrom(row.from);
      })
      .catch(() => setErr("The store list did not come back."))
      .finally(() => setBusy(false));
  }

  function unlock() {
    if (!navigator.geolocation) {
      load("dfw");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => load("near", { lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => load("dfw"),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  function pick(store: GreenStore) {
    const next = { name: store.name, line: store.line, until: Date.now() + HOLD_MS, lat: store.lat, lng: store.lng };
    window.sessionStorage.setItem(LOCK, JSON.stringify(next));
    setLock(next);
  }

  const maps = lock?.lat != null && lock.lng != null ? `https://maps.google.com/?q=${lock.lat},${lock.lng}` : "";

  return (
    <div className="flex flex-col gap-4 pb-4">
      <div className="flex items-center gap-2">
        <span className="size-3 rounded-full bg-[#3dff7a]" />
        <p className="text-[11px] tracking-[0.16em] text-[#3dff7a] uppercase">Green Dot</p>
      </div>
      <h2 className="text-[34px] leading-none font-semibold tracking-tight">How to add cash</h2>
      <ol className="rounded-[28px] bg-[#141414] px-4 py-1">
        {STEPS.map(([title, line], i) => (
          <li key={title} className="flex gap-3 border-t border-white/10 py-3.5 first:border-t-0">
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 text-sm">{i + 1}</span>
            <span>
              <span className="block text-[15px] font-semibold">{title}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-white/50">{line}</span>
            </span>
          </li>
        ))}
      </ol>
      {lock ? (
        <div className="rounded-[28px] border border-[#3dff7a]/40 bg-[#07140c] px-4 py-4">
          <p className="text-[11px] tracking-[0.16em] text-[#3dff7a] uppercase">Open · {left}</p>
          <p className="mt-1 text-xl font-semibold">{lock.name}</p>
          <p className="mt-1 text-sm text-white/60">{lock.line}</p>
          <p className="mt-2 text-[13px] text-white/45">Give the cashier the cash. $20 to $500. This store locks again when the clock hits zero.</p>
          {maps ? (
            <a href={maps} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-11 items-center rounded-full bg-[#3dff7a] px-4 text-sm font-semibold text-black">
              Directions
            </a>
          ) : null}
        </div>
      ) : null}
      <div className="flex gap-2 overflow-x-auto">
        {PLACES.map((row) => (
          <button key={row.id} type="button" disabled={busy} onClick={() => (row.id === "near" ? unlock() : load(row.id))} className={`h-9 shrink-0 rounded-full px-3 text-xs font-semibold ${place === row.id ? "bg-[#3dff7a] text-black" : "bg-white/10 text-white/70"}`}>
            {row.label}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (city.trim()) load(city.trim());
        }}
      >
        <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Any US city" className="h-12 min-w-0 flex-1 rounded-full border border-white/10 bg-black px-4 text-sm outline-none" />
        <button type="submit" disabled={busy || city.trim().length < 2} className="h-12 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">Go</button>
      </form>
      {stores.length ? (
        <ul className="overflow-hidden rounded-[28px] bg-[#141414]">
          {stores.map((store) => {
            const open = lock?.name === store.name && lock.line === store.line;
            return (
              <li key={store.id} className="border-t border-white/10 first:border-t-0">
                <button type="button" onClick={() => pick(store)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className={`size-2.5 shrink-0 rounded-full ${open ? "bg-[#3dff7a]" : "bg-white/25"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{store.name}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-white/45">{store.line}{store.miles != null ? ` · ${store.miles.toFixed(1)} mi` : ""}</span>
                  </span>
                  <span className="text-xs text-white/35">{open ? "Open" : "Tap"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {from === "map" && stores.length ? <p className="text-[12px] leading-snug text-white/35">Walmart, CVS, Walgreens, 7-Eleven, and Rite Aid. Those are the chains Green Dot uses for cash. Tap one. It stays open for 30 minutes.</p> : null}
      {err ? <p className="text-sm text-[#ffb4b4]">{err}</p> : null}
      <button type="button" disabled={busy} onClick={unlock} className="min-h-14 rounded-full bg-white text-base font-semibold text-black disabled:opacity-40">
        {busy ? "Finding stores" : "Unlock locations near me"}
      </button>
    </div>
  );
}
