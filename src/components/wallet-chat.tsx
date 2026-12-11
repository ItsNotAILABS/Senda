import { useEffect, useState } from "react";
import { toast } from "sonner";
import { openChat, postChat, readChat } from "@/lib/wallet-chat";
import { connectPhantom, phantomProvider, readChain, type ChainWallet, type PhantomProvider } from "@/lib/phantom";

const BLOCK = "senda.chat.block";
const OPEN = "senda.chat.open";

function short(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

async function signBytes(message: string): Promise<string> {
  const provider = phantomProvider() as (PhantomProvider & { signMessage?: (msg: Uint8Array) => Promise<{ signature: Uint8Array } | Uint8Array> }) | null;
  if (!provider?.signMessage) throw new Error("This wallet cannot sign a message. Connect Phantom.");
  const signed = await provider.signMessage(new TextEncoder().encode(message));
  const raw = signed instanceof Uint8Array ? signed : signed.signature;
  let bin = "";
  for (const byte of raw) bin += String.fromCharCode(byte);
  return btoa(bin);
}

function blocked(): string[] {
  try {
    const rows = JSON.parse(window.localStorage.getItem(BLOCK) || "[]") as string[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function AccountPlate({ owner }: { owner: string }) {
  const [chain, setChain] = useState<ChainWallet | null>(null);
  const [qr, setQr] = useState("");

  useEffect(() => {
    if (!owner) return;
    let live = true;
    readChain(owner).then((row) => live && setChain(row)).catch(() => undefined);
    void import("qrcode").then((QR) => QR.toDataURL(owner, { margin: 1, width: 168, color: { dark: "#111111", light: "#ffffff" } })).then((url) => live && setQr(url));
    return () => {
      live = false;
    };
  }, [owner]);

  const exists = Boolean(chain && (chain.sol > 0 || chain.tokens.length > 0 || chain.txs.length > 0));

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Account</p>
          <p className="mt-1 break-all font-mono text-sm">{owner}</p>
          <p className="mt-2 text-sm text-white/60">
            {chain ? (exists ? `${chain.sol.toLocaleString("en-US", { maximumFractionDigits: 4 })} SOL on this account` : "No lamports yet. The account has not been created on-chain.") : "Reading the account…"}
          </p>
        </div>
        {qr ? <img src={qr} alt="Address" className="h-24 w-24 rounded-xl bg-white" /> : null}
      </div>
      <a href={`https://solscan.io/account/${owner}`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs text-[#d6ff4a]">
        Open the same account on Solscan
      </a>
      {chain && chain.txs.length ? (
        <ul className="mt-3 divide-y divide-white/10">
          {chain.txs.slice(0, 4).map((tx) => (
            <li key={tx.signature} className="flex items-center justify-between py-2 font-mono text-xs">
              <a href={`https://solscan.io/tx/${tx.signature}`} target="_blank" rel="noreferrer">{tx.signature.slice(0, 12)}…</a>
              <span className="text-white/40">{tx.err ? "failed" : "ok"}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function WalletChat({ owner }: { owner: string }) {
  const [openSig, setOpenSig] = useState("");
  const [peer, setPeer] = useState("");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<{ from: string; to: string; text: string; at: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [blocks, setBlocks] = useState<string[]>([]);

  useEffect(() => {
    setBlocks(blocked());
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(OPEN) || "") as { address?: string; signature?: string };
      if (saved.address === owner && saved.signature) setOpenSig(saved.signature);
    } catch {
      /* no session */
    }
  }, [owner]);

  useEffect(() => {
    if (!owner || !openSig) return;
    let live = true;
    const pull = () => {
      readChat({ data: { address: owner, signature: openSig } })
        .then((next) => live && setRows(next))
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 8000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [owner, openSig]);

  const peers = [...new Set(rows.map((row) => (row.from === owner ? row.to : row.from)))].filter((addr) => !blocks.includes(addr));
  const who = peer.trim();
  const thread = who ? rows.filter((row) => (row.from === who && row.to === owner) || (row.from === owner && row.to === who)) : [];
  const hidden = blocks.includes(who);

  async function enter() {
    setBusy(true);
    try {
      if (!owner) await connectPhantom();
      const signature = await signBytes(`Senda chat open\n${owner}`);
      await openChat({ data: { address: owner, signature } });
      window.sessionStorage.setItem(OPEN, JSON.stringify({ address: owner, signature }));
      setOpenSig(signature);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The wallet did not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const body = text.trim();
    if (!who || who.length < 32) return toast.error("Enter their Solana address.");
    if (!body) return;
    if (blocks.includes(who)) return toast.error("You blocked this address.");
    setBusy(true);
    try {
      const at = new Date().toISOString();
      const signature = await signBytes(`Senda chat\n${owner}\n${who}\n${body}\n${at}`);
      await postChat({ data: { from: owner, to: who, text: body, at, signature } });
      setText("");
      setRows(await readChat({ data: { address: owner, signature: openSig } }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The message was not stored.");
    } finally {
      setBusy(false);
    }
  }

  function block() {
    if (!who) return;
    const next = blocks.includes(who) ? blocks.filter((row) => row !== who) : [...blocks, who];
    setBlocks(next);
    window.localStorage.setItem(BLOCK, JSON.stringify(next));
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Wallet chat</p>
      <h2 className="mt-1 text-xl font-semibold">Address to address</h2>
      <p className="mt-1 text-sm text-white/55">You sign each message. It is stored off-chain. There is no fee. Senda can read it. It is not end-to-end.</p>
      {!openSig ? (
        <button type="button" disabled={busy || !owner} onClick={() => void enter()} className="mt-4 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
          {owner ? "Sign in with this wallet" : "Connect a wallet first"}
        </button>
      ) : (
        <>
          {peers.length && !who ? (
            <ul className="mt-4 divide-y divide-white/10">
              {peers.map((addr) => {
                const last = [...rows].reverse().find((row) => row.from === addr || row.to === addr);
                return (
                  <li key={addr}>
                    <button type="button" onClick={() => setPeer(addr)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
                      <span className="font-mono text-sm">{short(addr)}</span>
                      <span className="truncate text-xs text-white/40">{last?.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <input value={peer} onChange={(event) => setPeer(event.target.value.trim())} placeholder="Their Solana address" className="mt-4 min-h-11 w-full rounded-2xl bg-black/40 px-3 font-mono text-sm outline-none" />
          <div className="mt-3 flex max-h-72 flex-col gap-2 overflow-y-auto">
            {hidden ? <p className="text-sm text-white/50">You blocked this address. Their messages stay hidden.</p> : null}
            {!hidden && thread.length === 0 ? <p className="text-sm text-white/40">No messages with this address yet.</p> : null}
            {!hidden
              ? thread.map((row) => (
                  <div key={row.at + row.text} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${row.from === owner ? "ml-auto bg-[#d6ff4a] text-black" : "bg-white/10"}`}>
                    <p>{row.text}</p>
                    <p className={`mt-1 font-mono text-[10px] ${row.from === owner ? "text-black/50" : "text-white/40"}`}>{short(row.from)} · {row.at.slice(11, 16)}</p>
                  </div>
                ))
              : null}
          </div>
          <div className="mt-3 flex gap-2">
            <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Message" className="min-h-11 min-w-0 flex-1 rounded-full bg-black/40 px-4 text-sm outline-none" />
            <button type="button" disabled={busy} onClick={() => void send()} className="h-11 rounded-full bg-[#d6ff4a] px-4 text-sm font-semibold text-black disabled:opacity-40">
              Send
            </button>
          </div>
          <button type="button" onClick={block} className="mt-2 text-xs text-white/40">
            {who && blocks.includes(who) ? "Unblock this address" : "Block this address"}
          </button>
        </>
      )}
    </section>
  );
}
