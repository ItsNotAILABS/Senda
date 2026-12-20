import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { messagingKey, publishKey, publishedKey, readMail, sendMail, type Mail } from "@/lib/chain-mail";
import { connectPhantom, readChain, type ChainWallet } from "@/lib/phantom";
import { askDesk } from "@/lib/agent-talk";
import { askLocal } from "@/lib/local-model";
import { readModel } from "@/lib/model-lane";
import { listWorkers, type Worker } from "@/lib/agent-workspace";
import { spendCap } from "@/lib/spend-cap";

const BLOCK = "senda.chat.block";
const TERMS = "senda.mail.terms";
const AGENT_BOX = "senda.msg.agent.v1";

type Line = { id: string; role: "you" | "agent"; text: string; at: number };
type Face = { id: string; name: string; purpose: string };

const HOUSE: Face[] = [
  { id: "desk", name: "Desk", purpose: "The money desk. Reads a name, queues a trade under the cap, and does not sign." },
  { id: "forge", name: "Forge", purpose: "Builds the thing they described. Says what it will and will not do." },
  { id: "radar", name: "Radar", purpose: "Watches the book and says what moved. Does not trade." },
];

function short(addr: string) {
  return `${addr.slice(0, 4)}…${addr.slice(-4)}`;
}

function when(at: number | null) {
  if (!at) return "";
  return new Date(at * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function clock(at: number) {
  return new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function blocked(): string[] {
  try {
    const rows = JSON.parse(window.localStorage.getItem(BLOCK) || "[]") as string[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function agentBook(): Record<string, Line[]> {
  try {
    const rows = JSON.parse(window.localStorage.getItem(AGENT_BOX) || "{}") as Record<string, Line[]>;
    return rows && typeof rows === "object" ? rows : {};
  } catch {
    return {};
  }
}

function saveAgent(id: string, rows: Line[]) {
  const book = agentBook();
  book[id] = rows.slice(-40);
  window.localStorage.setItem(AGENT_BOX, JSON.stringify(book));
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
  const [ready, setReady] = useState(false);
  const [secret, setSecret] = useState<Uint8Array | null>(null);
  const [mine, setMine] = useState<Uint8Array | null>(null);
  const [peer, setPeer] = useState("");
  const [agentId, setAgentId] = useState("");
  const [find, setFind] = useState("");
  const [draft, setDraft] = useState("");
  const [composing, setComposing] = useState(false);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Mail[]>([]);
  const [their, setTheir] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [blocks, setBlocks] = useState<string[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [talk, setTalk] = useState<Record<string, Line[]>>({});
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setBlocks(blocked());
    setWorkers(listWorkers());
    setTalk(agentBook());
    try {
      setReady(window.sessionStorage.getItem(TERMS) === owner);
    } catch {
      setReady(false);
    }
  }, [owner]);

  useEffect(() => {
    if (!ready || !secret || !mine) return;
    let live = true;
    const pull = () => {
      readMail({ owner, secret, mine })
        .then((next) => live && setRows(next))
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 12_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [owner, ready, secret, mine]);

  useEffect(() => {
    const who = peer.trim();
    if (who.length < 32) {
      setTheir(null);
      return;
    }
    let live = true;
    publishedKey(who)
      .then((key) => live && setTheir(key))
      .catch(() => live && setTheir(null));
    return () => {
      live = false;
    };
  }, [peer]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [peer, agentId, rows, talk, asking]);

  const faces: Face[] = [
    ...HOUSE,
    ...workers.map((row) => ({ id: row.id, name: row.name, purpose: row.purpose || "An agent on this desk." })),
  ];
  const q = find.trim().toLowerCase();
  const shownFaces = faces.filter((row) => !q || `${row.name} ${row.purpose}`.toLowerCase().includes(q));
  const peers = [...new Set(rows.map((row) => (row.from === owner ? row.to : row.from)))].filter((addr) => addr && addr !== owner && !blocks.includes(addr) && (!q || addr.toLowerCase().includes(q)));
  const who = peer.trim();
  const thread = who ? rows.filter((row) => (row.from === who && row.to === owner) || (row.from === owner && row.to === who)) : [];
  const hidden = blocks.includes(who);
  const face = faces.find((row) => row.id === agentId) ?? null;
  const lines = face ? talk[face.id] ?? [] : [];
  const unlocked = Boolean(ready && secret && mine);

  async function agree() {
    setBusy(true);
    try {
      if (!owner) await connectPhantom();
      const pair = await messagingKey();
      const posted = await publishedKey(owner);
      if (!posted) await publishKey(owner, pair.publicKey);
      window.sessionStorage.setItem(TERMS, owner);
      setSecret(pair.secretKey);
      setMine(pair.publicKey);
      setReady(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The wallet did not sign.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const body = text.trim();
    if (!secret || !mine) return;
    if (!who || who.length < 32) return toast.error("Enter their Solana address.");
    if (!body) return;
    if (blocks.includes(who)) return toast.error("You blocked this address.");
    if (!their) return toast.error("That address has not opened messaging yet. They accept once, then you can seal a message to them.");
    setBusy(true);
    try {
      const signature = await sendMail({ owner, to: who, text: body, secret, mine, theirPublic: their });
      setText("");
      setRows((cur) => [...cur, { signature, from: owner, to: who, text: body, at: Math.floor(Date.now() / 1000), sealed: false }]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The message was not sent.");
    } finally {
      setBusy(false);
    }
  }

  async function tellAgent() {
    if (!face) return;
    const body = text.trim();
    if (!body || asking) return;
    const now = Date.now();
    const prior = [...(talk[face.id] ?? []), { id: `${now}-you`, role: "you" as const, text: body, at: now }];
    setTalk((cur) => ({ ...cur, [face.id]: prior }));
    saveAgent(face.id, prior);
    setText("");
    setAsking(true);
    try {
      const lane = readModel();
      if (lane.provider === "local") {
        const words = await askLocal(lane.model, `You are ${face.name}. ${face.purpose} ${body}`);
        const next = [...prior, { id: `${now}-agent`, role: "agent" as const, text: words, at: Date.now() }];
        setTalk((cur) => ({ ...cur, [face.id]: next }));
        saveAgent(face.id, next);
        return;
      }
      const answer = await askDesk({
        data: {
          text: `You are ${face.name}. ${face.purpose} Reply as that person, in a short message. The user said: ${body}`,
          cap: spendCap(),
          book: [],
          agents: faces.slice(0, 8).map((row) => ({ name: row.name, purpose: row.purpose.slice(0, 180) })),
          history: prior.slice(-8, -1).map((row) => ({ role: row.role === "you" ? "user" as const : "assistant" as const, text: row.text.slice(0, 800) })),
        },
      });
      const next = [
        ...prior,
        { id: `${now}-agent`, role: "agent" as const, text: answer.ok ? answer.text : answer.error, at: Date.now() },
      ];
      setTalk((cur) => ({ ...cur, [face.id]: next }));
      saveAgent(face.id, next);
    } catch (error) {
      const next = [...prior, { id: `${now}-miss`, role: "agent" as const, text: error instanceof Error ? error.message : "I didn't get that out.", at: Date.now() }];
      setTalk((cur) => ({ ...cur, [face.id]: next }));
      saveAgent(face.id, next);
    } finally {
      setAsking(false);
    }
  }

  function block() {
    if (!who) return;
    const next = blocks.includes(who) ? blocks.filter((row) => row !== who) : [...blocks, who];
    setBlocks(next);
    window.localStorage.setItem(BLOCK, JSON.stringify(next));
  }

  function openAddress() {
    const next = draft.trim();
    if (!unlocked) {
      toast.error("Unlock sealed messages first. Agents are already open.");
      return;
    }
    if (next.length < 32) return toast.error("That is not a Solana address.");
    setPeer(next);
    setAgentId("");
    setComposing(false);
    setDraft("");
  }

  if (face) {
    return (
      <section className="msg-app flex min-h-[78vh] flex-col">
        <header className="msg-bar flex items-center gap-3 px-3 py-3">
          <button type="button" onClick={() => setAgentId("")} className="grid size-9 place-items-center rounded-full text-lg text-[#d6ff4a]" aria-label="Back">
            ‹
          </button>
          <span className="msg-face msg-face-agent">{face.name.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-semibold">{face.name}</p>
            <p className="text-[12px] text-[#d6ff4a]">Agent{asking ? " · writing" : ""}</p>
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-4">
          {lines.length === 0 ? <p className="mx-auto max-w-xs pt-8 text-center text-sm text-white/40">{face.purpose}</p> : null}
          {lines.map((row) => (
            <div key={row.id} className={`flex ${row.role === "you" ? "justify-end" : "justify-start"}`}>
              <div className={row.role === "you" ? "msg-me" : "msg-them"}>
                <p>{row.text}</p>
                <p className="msg-time">{clock(row.at)}</p>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
        <Composer value={text} setValue={setText} busy={asking} placeholder={`Message ${face.name}`} onSend={() => void tellAgent()} />
      </section>
    );
  }

  if (who) {
    return (
      <section className="msg-app flex min-h-[78vh] flex-col">
        <header className="msg-bar flex items-center gap-3 px-3 py-3">
          <button type="button" onClick={() => setPeer("")} className="grid size-9 place-items-center rounded-full text-lg text-[#d6ff4a]" aria-label="Back">
            ‹
          </button>
          <span className="msg-face">{who.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[15px]">{short(who)}</p>
            <p className="text-[12px] text-[#d6ff4a]">{their ? "Sealed · key on Solana" : "No key yet"}</p>
          </div>
          <button type="button" onClick={block} className="text-[12px] text-white/40">{hidden ? "Unblock" : "Block"}</button>
        </header>
        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-4">
          {hidden ? <p className="text-center text-sm text-white/45">You blocked this address.</p> : null}
          {!hidden && thread.length === 0 ? <p className="pt-8 text-center text-sm text-white/40">Nothing sealed to this address yet.</p> : null}
          {!hidden
            ? thread.map((row) => {
                const mineRow = row.from === owner;
                return (
                  <div key={row.signature} className={`flex ${mineRow ? "justify-end" : "justify-start"}`}>
                    <a href={`https://solscan.io/tx/${row.signature}`} target="_blank" rel="noreferrer" className={mineRow ? "msg-me" : "msg-them"}>
                      <p>{row.sealed ? "Sealed. This key cannot open it." : row.text}</p>
                      <p className="msg-time">{when(row.at)} · on Solana</p>
                    </a>
                  </div>
                );
              })
            : null}
          <div ref={end} />
        </div>
        <Composer value={text} setValue={setText} busy={busy || !their} placeholder={their ? "Sealed message" : "They have to agree first"} onSend={() => void send()} />
      </section>
    );
  }

  return (
    <section className="msg-app min-h-[78vh]">
      <header className="px-4 pt-2 pb-1">
        <div className="flex items-end justify-between">
          <h2 className="text-[34px] leading-none font-semibold tracking-tight">Messages</h2>
          <button type="button" onClick={() => (unlocked ? setComposing(true) : void agree())} className="mb-1 text-[15px] font-semibold text-[#d6ff4a]">
            {unlocked ? "New" : busy ? "Waiting" : ready ? "Unlock" : "Agree"}
          </button>
        </div>
        <input value={find} onChange={(event) => setFind(event.target.value)} placeholder="Search" className="msg-search mt-3" />
      </header>
      <div className="mt-3 flex gap-3 overflow-x-auto px-4 pb-2">
        {shownFaces.map((row) => (
          <button key={row.id} type="button" onClick={() => { setAgentId(row.id); setPeer(""); }} className="w-16 shrink-0 text-center">
            <span className="msg-face msg-face-agent mx-auto">{row.name.slice(0, 1)}</span>
            <span className="mt-1 block truncate text-[11px]">{row.name}</span>
            <span className="msg-chip">Agent</span>
          </button>
        ))}
      </div>
      {composing ? (
        <div className="mx-4 mt-2 flex gap-2">
          <input value={draft} onChange={(event) => setDraft(event.target.value.trim())} placeholder="Their Solana address" className="msg-search font-mono" />
          <button type="button" onClick={openAddress} className="gloss-yellow min-h-11 rounded-full px-4 text-sm font-semibold">Open</button>
        </div>
      ) : null}
      <ul className="mt-2">
        {shownFaces.map((row) => {
          const last = [...(talk[row.id] ?? [])].at(-1);
          return (
            <li key={row.id}>
              <button type="button" onClick={() => setAgentId(row.id)} className="msg-row">
                <span className="msg-face msg-face-agent">{row.name.slice(0, 1)}</span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[16px] font-semibold">{row.name}</span>
                    <span className="msg-chip">Agent</span>
                  </span>
                  <span className="block truncate text-[13px] text-white/45">{last?.text || row.purpose}</span>
                </span>
                <span className="text-[11px] text-white/30">{last ? clock(last.at) : ""}</span>
              </button>
            </li>
          );
        })}
        {peers.map((addr) => {
          const last = [...rows].reverse().find((row) => row.from === addr || row.to === addr);
          return (
            <li key={addr}>
              <button type="button" onClick={() => setPeer(addr)} className="msg-row">
                <span className="msg-face">{addr.slice(0, 1)}</span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block font-mono text-[15px]">{short(addr)}</span>
                  <span className="block truncate text-[13px] text-white/45">{last?.sealed ? "Sealed" : last?.text}</span>
                </span>
                <span className="text-[11px] text-white/30">{when(last?.at ?? null)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!unlocked ? <p className="px-4 pt-4 text-center text-xs text-white/35">Agents are open. A wallet thread stays sealed until you agree.</p> : null}
    </section>
  );
}

function Composer({ value, setValue, busy, placeholder, onSend }: { value: string; setValue: (v: string) => void; busy: boolean; placeholder: string; onSend: () => void }) {
  return (
    <div className="msg-bar px-3 py-2">
      <div className="flex items-end gap-2">
        <textarea
          value={value}
          rows={1}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder={placeholder}
          className="msg-compose"
        />
        <button type="button" disabled={busy || !value.trim()} onClick={onSend} className="gloss-yellow grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold disabled:opacity-40" aria-label="Send">
          ↑
        </button>
      </div>
    </div>
  );
}
