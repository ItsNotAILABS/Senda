import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FX_HELD, USDC, fxByCode, rawOf, type FxMoney } from "@/lib/fx-account";
import { quoteRoute, signRoute } from "@/lib/jup-sign";
import { connectPhantom, splHolding } from "@/lib/phantom";
import { cn } from "@/lib/utils";

function show(n: number, code: string): string {
  if (!(n > 0)) return `0 ${code}`;
  const digits = n >= 100 ? 2 : 4;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: digits })} ${code}`;
}

/** A currency account. Dollars stay USDC. Moving in swaps to the peso, euro, pound, or franc token. Investing is a different desk. */
export function FxAccount({ owner, code }: { owner: string; code?: string }) {
  const [who, setWho] = useState(owner);
  const [held, setHeld] = useState<FxMoney>(fxByCode(code || "") ?? FX_HELD[0]);
  const [side, setSide] = useState<"in" | "out">("in");
  const [raw, setRaw] = useState("25");
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const amount = Number(raw);

  useEffect(() => {
    setWho(owner);
  }, [owner]);

  useEffect(() => {
    const next = fxByCode(code || "");
    if (next) setHeld(next);
  }, [code]);

  useEffect(() => {
    if (!who) return;
    let live = true;
    void (async () => {
      const next: Record<string, number> = {};
      const rows = [USDC, ...FX_HELD];
      await Promise.all(
        rows.map(async (row) => {
          try {
            const bag = await splHolding(who, row.mint);
            next[row.code] = bag.ui;
          } catch {
            next[row.code] = 0;
          }
        }),
      );
      if (live) setBalances(next);
    })();
    return () => {
      live = false;
    };
  }, [who, busy]);

  useEffect(() => {
    if (!(amount > 0)) {
      setPreview("");
      return;
    }
    let live = true;
    const into = side === "in";
    const inputMint = into ? USDC.mint : held.mint;
    const outputMint = into ? held.mint : USDC.mint;
    const inDecimals = into ? USDC.decimals : held.decimals;
    const outDecimals = into ? held.decimals : USDC.decimals;
    const outCode = into ? held.code : "USDC";
    quoteRoute({ inputMint, outputMint, amountRaw: rawOf(amount, inDecimals), outDecimals })
      .then((q) => {
        if (live) setPreview(`About ${show(q.outUi, outCode)}. You still sign. The convert is free.`);
      })
      .catch(() => {
        if (live) setPreview("No quote on that size.");
      });
    return () => {
      live = false;
    };
  }, [amount, held, side]);

  async function go() {
    let wallet = who;
    if (!wallet) {
      try {
        wallet = await connectPhantom();
        setWho(wallet);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Connect the wallet.");
        return;
      }
    }
    if (!(amount > 0)) {
      toast.error("Enter an amount.");
      return;
    }
    setBusy(true);
    try {
      const into = side === "in";
      const inputMint = into ? USDC.mint : held.mint;
      const outputMint = into ? held.mint : USDC.mint;
      const inDecimals = into ? USDC.decimals : held.decimals;
      const outDecimals = into ? held.decimals : USDC.decimals;
      const quoted = await quoteRoute({ inputMint, outputMint, amountRaw: rawOf(amount, inDecimals), outDecimals });
      const usd = into ? amount : quoted.outUi;
      if (!(usd > 0)) throw new Error("No quote on that size.");
      const done = await signRoute({
        owner: wallet,
        inputMint,
        outputMint,
        amountRaw: rawOf(amount, inDecimals),
        outDecimals,
        inDecimals,
        usd,
        asSwap: true,
        paidSymbol: into ? "USDC" : held.code,
        recvSymbol: into ? held.code : "USDC",
      });
      toast.success(`Signed. ${show(done.outUi, into ? held.code : "USDC")}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The wallet did not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      <div>
        <p className="font-mono text-[10px] tracking-[0.16em] text-[#d6ff4a] uppercase">Currency account</p>
        <h2 className="mt-1 text-xl font-semibold">Pesos, euros, pounds, francs.</h2>
        <p className="mt-1 text-sm text-white/55">
          This is not the investing account. Dollars stay USDC in this wallet. Moving in swaps to the currency token. Moving out swaps it back. Same wallet, separate from a trade. The yen and the real do not have a Solana token that quotes, so they are not a button.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        <li className="rounded-2xl border border-white/10 bg-black/30 px-3 py-3">
          <p className="text-[11px] text-white/45">Dollars</p>
          <p className="mt-1 font-mono text-sm">{show(balances.USDC || 0, "USDC")}</p>
        </li>
        {FX_HELD.map((row) => (
          <li key={row.code}>
            <button
              type="button"
              onClick={() => setHeld(row)}
              className={cn("w-full rounded-2xl border px-3 py-3 text-left", held.code === row.code ? "border-[#e6c15a] bg-[#e6c15a]/10" : "border-white/10 bg-black/30")}
            >
              <p className="text-[11px] text-white/45">{row.name}</p>
              <p className="mt-1 font-mono text-sm">{show(balances[row.code] || 0, row.code)}</p>
              <p className="mt-1 text-[10px] text-white/35">{row.issuer}</p>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button type="button" onClick={() => setSide("in")} className={cn("min-h-11 flex-1 rounded-full text-sm font-semibold", side === "in" ? "bg-white text-black" : "bg-white/10")}>
          Move in
        </button>
        <button type="button" onClick={() => setSide("out")} className={cn("min-h-11 flex-1 rounded-full text-sm font-semibold", side === "out" ? "bg-white text-black" : "bg-white/10")}>
          Move out
        </button>
      </div>
      <input
        inputMode="decimal"
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
        aria-label="Amount"
        className="min-h-14 w-full bg-transparent font-mono text-4xl tabular-nums outline-none"
      />
      <p className="text-xs text-white/45">{side === "in" ? `USDC into ${held.name}` : `${held.name} back to USDC`}</p>
      {preview ? <p className="text-sm text-white/70">{preview}</p> : null}
      <button type="button" disabled={busy || !(amount > 0)} onClick={() => void go()} className="min-h-12 rounded-full bg-[#e6c15a] text-base font-semibold text-black disabled:opacity-40">
        {busy ? "Waiting for the wallet" : side === "in" ? `Move USDC into ${held.code}` : `Move ${held.code} out`}
      </button>
    </div>
  );
}
