import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BUILD, BUILD_NAME } from "@/lib/build-stamp";
import { bring, sendCap, type Brought, type BroughtAsset, type BroughtKind } from "@/lib/brought-rail";
import { keyDoors } from "@/lib/key-doors.server";
import { connectPhantom } from "@/lib/phantom";
import { paySol, payUsdc } from "@/lib/solana-pay";

const KEY = "senda.brought.v1";

function load(): Brought[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as Brought[];
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

/** Cards and systems the person brought. The list stays in this browser. */
export function BroughtDesk() {
  const [rows, setRows] = useState<Brought[]>([]);
  const [kind, setKind] = useState<BroughtKind>("card");
  const [name, setName] = useState("");
  const [network, setNetwork] = useState("Visa");
  const [last4, setLast4] = useState("");
  const [asset, setAsset] = useState<BroughtAsset>("USDC");
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [doors, setDoors] = useState({ stripeSecret: false, stripePublic: false, jupiter: false });

  useEffect(() => {
    setRows(load());
    void keyDoors().then(setDoors).catch(() => undefined);
  }, []);

  function save(next: Brought[]) {
    setRows(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }

  function add() {
    const row = bring({ kind, name, network, last4, asset, address });
    if ("error" in row) {
      toast.error(row.error);
      return;
    }
    save([row, ...rows.filter((item) => item.address !== row.address)].slice(0, 12));
    setAddress("");
    setLast4("");
    toast.success(kind === "card" ? `Brought \u2022\u2022\u2022\u2022 ${row.last4}.` : `Brought ${row.name}.`);
  }

  async function fund(row: Brought) {
    const n = Number(amount);
    const cap = sendCap(row.asset, n);
    if (cap) {
      toast.error(cap);
      return;
    }
    try {
      const owner = await connectPhantom();
      const signature = row.asset === "SOL"
        ? await paySol({ owner, to: row.address, sol: n })
        : (await payUsdc({ owner, to: row.address, usd: n, memo: "bring", deskFee: false })).signature;
      toast.success(`Sent. ${signature.slice(0, 8)}\u2026 Their card still lives in their app.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was sent.");
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.14em] text-white/45 uppercase">Build {BUILD} \u00b7 {BUILD_NAME}</p>
      <h2 className="mt-1 text-lg font-semibold">Bring a card or a system</h2>
      <p className="mt-2 max-w-2xl text-sm text-white/55">
        This is not our Visa. You name what you already have, keep the last four, and paste the Solana address that app shows. The list stays in this browser. A full card number is refused. Stripe {doors.stripeSecret ? "can charge" : "cannot charge until STRIPE_SECRET_KEY is on the server"}. Jupiter {doors.jupiter ? "is on the keyed lane" : "is on the public lane until JUPITER_API_KEY is on the server"}.
      </p>
    </section>
  );
}
