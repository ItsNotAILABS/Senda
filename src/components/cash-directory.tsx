import { useEffect, useState } from "react";
import { CASH_WALLETS } from "@/lib/cash-wallets";

const KEY = "senda.cash.handles.v1";

function readHandles(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "") as Record<string, string>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

/** The international wallets. They live under More. They are not the cash deposit. */
export function CashDirectory() {
  const [open, setOpen] = useState<string | null>(null);
  const [handles, setHandles] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");

  useEffect(() => setHandles(readHandles()), []);

  const row = CASH_WALLETS.find((item) => item.id === open) ?? null;

  function save() {
    if (!row) return;
    const handle = draft.trim();
    if (handle.length < 3) return;
    const next = { ...handles, [row.id]: handle };
    window.localStorage.setItem(KEY, JSON.stringify(next));
    setHandles(next);
    setOpen(null);
  }

  return (
    <section id="deposit" className="scroll-mt-4 rounded-[22px] border border-white/10 bg-black">
      <div className="px-4 pt-4 pb-2">
        <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">More · Deposit</p>
        <h2 className="mt-1 text-[28px] leading-none font-semibold tracking-tight">More ways to pay</h2>
      </div>
      <ul>
        {CASH_WALLETS.map((item) => (
          <li key={item.id} className="border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                setOpen(item.id);
                setDraft(handles[item.id] || "");
              }}
              className="flex min-h-[68px] w-full items-center gap-3 px-4 text-left"
            >
              <span className="grid size-11 place-items-center rounded-full text-[13px] font-semibold text-white" style={{ background: item.ink }}>
                {item.mark}
              </span>
              <span className="min-w-0">
                <span className="block text-[16px] font-semibold">{item.name}</span>
                <span className="block text-[13px] text-white/45">{item.country}{handles[item.id] ? ` · ${handles[item.id]}` : ""}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {row ? (
        <div className="border-t border-white/10 px-4 py-4">
          <p className="text-sm font-semibold">{row.name}</p>
          <p className="mt-1 text-[13px] text-white/50">The id you use on {row.name}. It stays on this phone. Senda does not pay {row.name} from here.</p>
          <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Phone or handle" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black px-3 text-sm outline-none" />
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={save} className="h-11 flex-1 rounded-full bg-white text-sm font-semibold text-black">Save</button>
            <button type="button" onClick={() => setOpen(null)} className="h-11 flex-1 rounded-full border border-white/15 text-sm">Close</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
