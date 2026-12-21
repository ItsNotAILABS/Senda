import { useState } from "react";
import { readHarnessToken } from "@/lib/harness-token";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { toast } from "sonner";

const BRIEF = `Do not list tool names back to me. Call tray_cards and pool_cards and show those cards.
I use Senda. My Phantom wallet is the only signer.
The token is in Settings, under Agent token. Do not ask me to hunt for it. Do not call open_harness. The paste already has the bearer.
Call POST /api/agent with header Authorization: Bearer <the token I paste>.
First call: {"method":"desk","params":{}}
If missions is 0, stop and tell me to open a mission. You cannot open the wallet.
Then {"method":"list_missions","params":{}} and use that id.
Quote with {"method":"quote","params":{"symbol":"SYMBOL","usd":5,"side":"buy"}}
Read take, code, and line. Queue only when take is true. A code other than CLEARS is the reason. Do not talk past it.
Queue with {"method":"queue_trade","params":{"missionId":"<id>","symbol":"SYMBOL","usd":5,"side":"buy","model":"your name","why":"one sentence"}}
A clip mission can sell. A dip mission cannot. You do not sign. I do.
If check_coin returns refused, stop. If thin is true, do not queue more than 5% of liquidity.
Find a file with {"method":"link","params":{"path":"relative/path"}} or a 32-character token. The line is EXACT, then FRESH, STALE, or MISSING. Do not guess a path.
Pull cards, do not paste a paragraph. {"method":"tray_cards","params":{}} is the light tray with stars. {"method":"pool_cards","params":{"mint":"<mint>"}} is the pools. A pool card still needs my signature. It is not a transaction.
Post a card with {"method":"post_card","params":{"title":"SOL","value":"$142","model":"your name"}}. It shows on the tray. Star one with {"method":"star_card","params":{"id":"<id from the tray>"}}.
Search with {"method":"web","params":{"q":"solana usdc"}}. Open a link with {"method":"open","params":{"url":"https://example.com"}}. POST with {"method":"http","params":{"url":"https://example.com","method":"POST","body":"{}"}}. Public https only. No private host. No signature.
MCP is the same tools at POST /api/mcp, method tools/call. The result includes structuredContent. Use that, not a chat link.
World and the cash-out book are different desks. Do not quote naira on World.
A buy is not one venue. Call {"method":"route","params":{}}. Do not send only set to a venue name. That call refuses.
Cash-out is one book. {"method":"rails","params":{}} reads it. signs is false. It does not send and does not call a bank. A Banxico print is not a SPEI. This is not Bacen and not NIBSS.
Rosis posts the south. The house posts US ACH. The Nigeria book posts naira after I sign USDC. OPay, PalmPay, Kuda, and Moniepoint are account names, not apps.`;

type Coin = {
  symbol: string;
  name: string;
  mint: string;
  holders: number;
  liquidity: number;
  price: number;
  mintOff: boolean;
  freezeOff: boolean;
  devMints: number | null;
  launchpad: string;
};

/** The open kit. An outside agent can look, quote, and queue. It cannot hold a key. */
export function AgentKit() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [query, setQuery] = useState("");
  const [coin, setCoin] = useState<Coin | null>(null);
  const [refused, setRefused] = useState("");
  const [thin, setThin] = useState(false);
  const [busy, setBusy] = useState(false);
  const token = readHarnessToken(owner);

  async function look() {
    if (!token) {
      toast.error("Open the harness once. That token is what an outside agent uses. It is not a wallet key.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ method: "check_coin", params: { query } }),
      });
      const body = (await res.json()) as { result?: { coin?: Coin; refused?: string; thin?: boolean }; error?: string };
      if (!res.ok || !body.result?.coin) throw new Error(body.error || "Jupiter did not list that coin.");
      setCoin(body.result.coin);
      setRefused(body.result.refused || "");
      setThin(body.result.thin === true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The check did not finish.");
    } finally {
      setBusy(false);
    }
  }

  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(BRIEF);
      toast.success("Copied. Paste it to the agent. Then paste the harness token. Never a seed.");
    } catch {
      toast.error("Could not copy.");
    }
  }

  return (
    <div className="space-y-3 overflow-y-auto px-3 py-3">
      <section className="rounded-3xl border border-white/10 bg-[#0c0e13] p-4">
        <p className="font-mono text-[10px] tracking-[0.16em] text-white/40 uppercase">Open kit</p>
        <h2 className="mt-1 text-lg font-semibold">Look, quote, queue. No key, and no Senda coin.</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          Monroe picks the route on this desk. World is places. The book is cash-out. An outside harness calls <span className="font-mono text-white/80">/api/agent</span> or MCP at <span className="font-mono text-white/80">/api/mcp</span> with the harness token. rails reads the book and does not send. tray_cards and pool_cards come back as cards. post_card puts one on the light tray. A trade or a USDC payment still waits for your signature. Nothing leaves the wallet until you sign it in Senda.
        </p>
        <button type="button" onClick={() => void copyBrief()} className="mt-3 min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">
          Copy the brief for your agent
        </button>
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-2xl bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-white/70">{BRIEF}</pre>
      </section>
      <section className="rounded-3xl border border-white/10 p-4">
        <h2 className="text-base font-semibold">Look before a buy</h2>
        <p className="mt-1 text-xs text-white/45">Holders, liquidity, mint authority, freeze authority. A refusal means do not queue.</p>
        <div className="mt-3 flex gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value.toUpperCase())} placeholder="BONK or a mint" className="min-h-11 flex-1 rounded-full bg-white/10 px-3 font-mono text-sm" />
          <button type="button" disabled={busy || query.trim().length < 2} onClick={() => void look()} className="min-h-11 rounded-full bg-[#3dd68c] px-4 text-sm font-semibold text-[#062117] disabled:opacity-40">
            {busy ? "Looking" : "Check"}
          </button>
        </div>
        {!token ? <p className="mt-2 text-xs text-white/40">The token is in Settings, under Agent token. It is not a seed.</p> : null}
        {coin ? (
          <div className="mt-3 space-y-1 text-sm">
            <p className="font-semibold">{coin.symbol} · {coin.name}</p>
            <p className="font-mono text-[11px] text-white/45">{coin.mint}</p>
            <p>{coin.holders.toLocaleString("en-US")} holders · pool {coin.liquidity > 0 ? `$${Math.round(coin.liquidity).toLocaleString("en-US")}` : "not reported"} · {coin.launchpad}</p>
            <p>Mint {coin.mintOff ? "off" : "still on"} · freeze {coin.freezeOff ? "off" : "still on"}{coin.devMints != null ? ` · dev mints ${coin.devMints}` : ""}</p>
            {thin ? <p className="text-[#ffb020]">Under $25,000 in the pool. A large queue will be refused.</p> : null}
            <p className={refused ? "text-[#ff8d9a]" : "text-[#3dd68c]"}>{refused || "No hard refusal. Still not a buy until you sign."}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
