import { useEffect, useState } from "react";
import { launched } from "@/lib/launched";
import { loadKaminoVaults } from "@/lib/vault-book";
import { VAULT_SEATS } from "@/lib/vault-register";

export function VaultBoard() {
  const [kamino, setKamino] = useState<number | null>(null);
  const [coins, setCoins] = useState(0);

  useEffect(() => {
    setCoins(launched().length);
    let live = true;
    loadKaminoVaults()
      .then((rows) => live && setKamino(rows.length))
      .catch(() => live && setKamino(null));
    return () => {
      live = false;
    };
  }, []);

  const seats = VAULT_SEATS.map((row) => (row.id === "kamino" && kamino != null ? { ...row, count: String(kamino) } : row));

  return (
    <section className="mt-6">
      <p className="text-[13px] text-white/40">Separate</p>
      <h2 className="mt-1 text-[22px] font-semibold tracking-tight">The vaults already on this desk</h2>
      <p className="mt-2 text-[13px] text-white/45">
        {seats.length} seats. Coffer is four addresses plus a limit and a hold. Kamino is {kamino == null ? "its own list" : `${kamino} vaults`}. Launches on this phone: {coins}.
      </p>
      <div className="mt-4 hidden lg:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-[11px] tracking-[0.12em] text-white/40 uppercase">
              <th className="py-2 pr-3 font-medium">Vault</th>
              <th className="py-2 pr-3 font-medium">How many</th>
              <th className="py-2 pr-3 font-medium">Holds</th>
              <th className="py-2 pr-3 font-medium">Signs</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {seats.map((row) => (
              <tr key={row.id} className="border-t border-white/10">
                <td className="py-3 pr-3 font-semibold">{row.name}</td>
                <td className="py-3 pr-3 text-white/70">{row.count}</td>
                <td className="py-3 pr-3 text-white/70">{row.holds}</td>
                <td className="py-3 pr-3 text-white/70">{row.signs}</td>
                <td className="py-3 text-right"><a href={row.href} className="text-[#d6ff4a]">Open</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-col gap-3 lg:hidden">
        {seats.map((row) => (
          <article key={row.id} className="rounded-[22px] border border-white/10 bg-black px-4 py-4">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-[20px] leading-none font-semibold">{row.name}</h3>
              <p className="text-[12px] text-white/45">{row.count}</p>
            </div>
            <p className="mt-2 text-[14px] leading-snug text-white/70">{row.holds}</p>
            <p className="mt-2 text-[12px] text-white/40">Signs · {row.signs}</p>
            <a href={row.href} className="mt-3 inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Open {row.name}</a>
          </article>
        ))}
      </div>
      <LaunchRows />
    </section>
  );
}

function LaunchRows() {
  const [rows, setRows] = useState<ReturnType<typeof launched>>([]);
  useEffect(() => setRows(launched()), []);
  if (!rows.length) return null;
  return (
    <div className="mt-6">
      <h3 className="text-sm font-semibold">Launches on this phone · {rows.length}</h3>
      <table className="mt-2 hidden w-full text-left text-sm lg:table">
        <thead>
          <tr className="text-[11px] tracking-[0.12em] text-white/40 uppercase">
            <th className="py-2 pr-3 font-medium">Coin</th>
            <th className="py-2 pr-3 font-medium">Mode</th>
            <th className="py-2 pr-3 font-medium">Lock</th>
            <th className="py-2 font-medium">Receipt</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.mint} className="border-t border-white/10">
              <td className="py-2 pr-3 font-semibold">{row.symbol}</td>
              <td className="py-2 pr-3">{row.kind || "curve"}</td>
              <td className="py-2 pr-3">{row.lockSeconds ? `${row.lockSeconds / 86400}d` : "none"}</td>
              <td className="py-2 font-mono text-[11px] text-white/45">{row.receipt ? row.receipt.slice(0, 16) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-2 flex flex-col gap-2 lg:hidden">
        {rows.map((row) => (
          <li key={row.mint} className="rounded-2xl border border-white/10 px-3 py-3">
            <p className="text-base font-semibold">{row.symbol}</p>
            <p className="mt-1 text-[13px] text-white/55">{row.kind || "curve"} · {row.lockSeconds ? `${row.lockSeconds / 86400} day lock` : "no lock"}</p>
            <p className="mt-1 break-all font-mono text-[11px] text-white/35">{row.mint}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
