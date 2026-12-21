import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FilmBand } from "@/components/film-band";
import { MoneyBar } from "@/components/money-bar";
import { TabLead } from "@/components/tab-lead";
import { CashDirectory } from "@/components/cash-directory";
import { formatMoney } from "@/lib/wallet";
import { shortPk } from "@/lib/senda-keys";
import { OfferingBook } from "@/components/offering-book";
import { WalletPicker } from "@/components/wallet-picker";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cardFaces, cardSkin, dropFace, faceSrc, saveFace, setCardSkin } from "@/lib/card-skin";
import { RELEASE, RELEASE_NOTES } from "@/lib/release";
import { toast } from "sonner";
import { readHarnessToken, readKeys, writeKey, dropKey, type KeptKey } from "@/lib/harness-token";
import { chosenAccount } from "@/lib/wallets";

const CASH: { to: string; label: string; hint: string }[] = [
  { to: "/payments/add", label: "Add money", hint: "Card, bank, Apple Pay, USDC, SOL" },
  { to: "/payments", label: "Send", hint: "@tag, same cash" },
  { to: "/chat", label: "Chat", hint: "A signed message to another Solana address" },
  { to: "/payments/nearby", label: "Nearby", hint: "Bluetooth, NFC, or a note" },
  { to: "/payments/exchange", label: "Exchange", hint: "Hold EUR, MXN, USDC, SOL" },
  { to: "/world", label: "World", hint: "Places and the naira token. Cash out is the house book." },
];

const SETTINGS: { to: string; label: string; hint: string }[] = [
  { to: "/pro", label: "Pro", hint: "Armed on this phone. The agent clip follows your cap." },
  { to: "/notes", label: "Notes", hint: "Yours. They stay on this phone." },
  { to: "/feedback", label: "Feedback", hint: "A line and a picture. The desk replies." },
  { to: "/profile", label: "Profile", hint: "Name and badge" },
  { to: "/esim", label: "eSIM", hint: "Travel data. Install, refresh, add more." },
  { to: "/wallets", label: "Wallets", hint: "Phantom, Coffer, and the addresses that hold money" },
  { to: "/legal", label: "Privacy", hint: "What stays on this device, and what a signature puts on Solana" },
  { to: "/docs", label: "Docs", hint: "How the desk, the wallets, and the caps work" },
  { to: "/passport", label: "Passport", hint: "The identity on a product" },
  { to: "/login", label: "Sign in", hint: "Keep this wallet on the next visit" },
  { to: "/revolut", label: "Revolut", hint: "Fund a wallet and withdraw SOL" },
  { to: "/phantom", label: "Phantom", hint: "The Solana wallet that signs" },
  { to: "/metamask", label: "MetaMask", hint: "An Ethereum wallet" },
  { to: "/backpack", label: "Backpack", hint: "Another Solana wallet" },
];

const ALSO: { to: string; label: string; hint: string }[] = [
  { to: "/books", label: "Books", hint: "Internal tokens and the digest" },
  { to: "/social", label: "Play", hint: "Race, board, and a slip on the print" },
  { to: "/cards", label: "Cards", hint: "A number for a store" },
  { to: "/cover", label: "Cover", hint: "Phone, travel, rent, a haul, life" },
  { to: "/pre", label: "PreStocks", hint: "Buy, cover, spend, or see where a name stands" },
];

function CardLook() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address || chosenAccount();
  const [skin, setSkin] = useState("field");
  const [faces, setFaces] = useState(cardFaces());
  const [name, setName] = useState("");
  useEffect(() => {
    const sync = () => {
      setSkin(cardSkin());
      setFaces(cardFaces());
    };
    sync();
    window.addEventListener("senda-card-skin", sync);
    return () => window.removeEventListener("senda-card-skin", sync);
  }, []);
  useEffect(() => {
    if (owner.length < 32) return;
    void fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "list_faces", params: { owner } }),
    })
      .then((res) => res.json())
      .then((body: { result?: { faces?: { id: string; name: string; src: string }[] } }) => {
        for (const row of body.result?.faces || []) {
          if (row.id && row.src.startsWith("https://")) saveFace(row);
        }
        setFaces(cardFaces());
      })
      .catch(() => undefined);
  }, [owner]);
  function pick(id: string) {
    setCardSkin(id);
    setSkin(id);
  }
  async function upload(file: File) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bmp.width * scale));
      canvas.height = Math.max(1, Math.round(bmp.height * scale));
      canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/jpeg", 0.72);
      if (src.length > 380_000) {
        toast.error("That image is too heavy. Use a smaller one.");
        return;
      }
      const id = crypto.randomUUID();
      saveFace({ id, name: (name.trim() || file.name.replace(/\.[^.]+$/, "")).slice(0, 18) || "Face", src, href: "/invest" });
      const raw = window.localStorage.getItem("senda.market.order");
      if (raw) {
        const order = JSON.parse(raw) as string[];
        if (Array.isArray(order) && !order.includes(id)) window.localStorage.setItem("senda.market.order", JSON.stringify([...order, id]));
      }
      setName("");
      setFaces(cardFaces());
    } catch {
      toast.error("That image did not open.");
    }
  }
  const custom = faces.filter((row) => faceSrc(row.id));
  return (
    <div className="rounded-2xl border border-white/10 px-4 py-3">
      <p className="text-sm font-semibold">Market cards</p>
      <p className="mt-1 text-xs text-white/45">These are the pictures on the row under the balance. Hold one to move it or take it off. An agent posts one with post_face. Field and Senda are only the balance card.</p>
      <div className="mt-3 flex gap-2 overflow-x-auto">
        {(["field", "senda"] as const).map((id) => (
          <button key={id} type="button" onClick={() => pick(id)} className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${skin === id ? "bg-[#d6ff4a] text-black" : "bg-white/10 text-white/75"}`}>
            {id === "field" ? "Field" : "Senda"}
          </button>
        ))}
        {custom.map((row) => (
          <button key={row.id} type="button" onClick={() => pick(row.id)} className={`h-9 shrink-0 rounded-full px-4 text-sm font-semibold ${skin === row.id ? "bg-[#d6ff4a] text-black" : "bg-white/10 text-white/75"}`}>
            {row.name}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="h-11 min-w-0 flex-1 rounded-full bg-black/40 px-4 text-sm outline-none" />
        <label className="grid h-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white px-4 text-sm font-semibold text-black">
          Upload
          <input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} />
        </label>
      </div>
      {skin !== "field" && skin !== "senda" ? (
        <button type="button" onClick={() => dropFace(skin)} className="mt-2 text-[12px] text-[#ff8d9a]">Remove this face</button>
      ) : null}
    </div>
  );
}

function PhoneNotices() {
  const [on, setOn] = useState(false);
  const [line, setLine] = useState("Off. Nothing asks on launch.");
  useEffect(() => {
    const live = noticeOn();
    setOn(live);
    if (live) setLine("On. A fill, a deposit, or an agent reply can raise one banner.");
  }, []);
  async function toggle() {
    if (on) {
      setNoticeOn(false);
      setOn(false);
      setLine("Off. Nothing asks on launch.");
      return;
    }
    if (noticeSupport() === "ios-install") {
      setLine("On iPhone, add Senda to the home screen first. Then turn this on.");
      return;
    }
    const answer = await askNotices();
    if (answer !== "granted") {
      setOn(false);
      setLine(answer === "unsupported" ? "This browser cannot raise a banner." : "The phone said no. You can allow it in the phone’s own settings.");
      return;
    }
    setNoticeOn(true);
    setOn(true);
    setLine("On. A fill, a deposit, or an agent reply can raise one banner.");
    postNotice({ kind: "fill", title: "Notices are on", body: "Only a fill, a deposit, or an agent reply." });
  }
  return (
    <button type="button" onClick={() => void toggle()} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3 text-left">
      <span>
        <span className="block text-sm font-semibold">Notifications</span>
        <span className="block text-xs text-white/45">{line}</span>
      </span>
      <span className={`grid h-7 w-12 place-items-center rounded-full text-[10px] font-semibold ${on ? "bg-[#d6ff4a] text-black" : "bg-white/10 text-white/60"}`}>{on ? "On" : "Off"}</span>
    </button>
  );
}

function briefFor(origin: string, token: string): string {
  return `You are on Senda. Do not ask for a seed. Do not ask where the token is. Do not call open_harness. The token is in this message.
POST ${origin}/api/agent
Header: Authorization: Bearer ${token}
1. {"method":"desk","params":{}}
2. If missions is 0, stop. Tell me to open a mission in Agents. You cannot open one.
3. {"method":"list_missions","params":{}} and use that id.
4. {"method":"quote","params":{"symbol":"SOL","usd":5,"side":"buy"}}
   Queue only when take is true.
5. {"method":"queue_trade","params":{"missionId":"<id>","symbol":"SOL","usd":5,"side":"buy","model":"your name","why":"one sentence"}}
6. {"method":"tray_cards","params":{}} comes back as cards. Show the cards. Do not paste them as a paragraph.
You do not sign. I sign in Senda. This token is not a wallet key.
If a call returns 401, the token was rotated. Stop. Ask me to copy a new brief from Settings. Do not guess a token.`;
}

type Issued = { id: string; name: string; prefix: string; created: string; rotated: string | null; used: string | null; revoked: boolean };

function when(iso: string | null): string {
  if (!iso) return "Not used";
  const n = new Date(iso).getTime();
  if (!Number.isFinite(n)) return "Not used";
  return new Date(n).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function AgentToken() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address || chosenAccount();
  const [name, setName] = useState("Agent");
  const [rows, setRows] = useState<Issued[]>([]);
  const [local, setLocal] = useState<KeptKey[]>([]);
  const [busy, setBusy] = useState("");
  const bearer = local[0]?.token || readHarnessToken(owner);

  async function load(token: string) {
    if (!token) {
      setRows([]);
      return;
    }
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ method: "list_keys", params: {} }),
    });
    const body = (await res.json()) as { result?: { keys?: Issued[] }; error?: string };
    if (!res.ok || body.error) return;
    setRows((body.result?.keys || []).filter((row) => !row.revoked));
  }

  useEffect(() => {
    const kept = readKeys(owner);
    setLocal(kept);
    const token = kept[0]?.token || readHarnessToken(owner);
    if (token) void load(token);
  }, [owner]);

  async function issue(previous = "") {
    if (!owner || owner.length < 32) {
      toast.error("Connect the wallet that will sign.");
      return;
    }
    setBusy(previous || "new");
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "open_harness", params: { owner, name: name.trim() || "Agent", ...(previous ? { previous } : {}) } }),
      });
      const body = (await res.json()) as { result?: { token?: string; harnessId?: string; prefix?: string }; error?: string };
      const next = body.result?.token || "";
      if (!res.ok || body.error || !next) throw new Error(body.error || "The key was not issued.");
      const row: KeptKey = { id: body.result?.harnessId || "", name: name.trim() || "Agent", token: next, prefix: body.result?.prefix || next.slice(0, 12) };
      if (previous) {
        const old = readKeys(owner).find((item) => item.token === previous);
        if (old) dropKey(owner, old.id);
      }
      writeKey(owner, row);
      const kept = readKeys(owner);
      setLocal(kept);
      await load(next);
      toast.success(previous ? "Rotated. Copy the brief again. The old key is dead." : "Key issued. Copy the brief once.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The key was not issued.");
    } finally {
      setBusy("");
    }
  }

  async function revoke(id: string) {
    if (!bearer) return;
    setBusy(id);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
        body: JSON.stringify({ method: "revoke_key", params: { id } }),
      });
      const body = (await res.json()) as { error?: string };
      if (!res.ok || body.error) throw new Error(body.error || "That key was not revoked.");
      dropKey(owner, id);
      const kept = readKeys(owner);
      setLocal(kept);
      await load(kept[0]?.token || bearer);
      toast.success("Revoked. That agent can no longer queue.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That key was not revoked.");
    } finally {
      setBusy("");
    }
  }

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(briefFor(window.location.origin, token));
      toast.success("Copied. Paste it once.");
    } catch {
      toast.error("Could not copy.");
    }
  }

  const shown = rows.length ? rows : local.map((row) => ({ id: row.id, name: row.name, prefix: row.prefix, created: "", rotated: null, used: null, revoked: false }));

  return (
    <section id="agent-token" className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Keys</p>
      <h2 className="mt-1 text-lg font-semibold">Agent keys</h2>
      <p className="mt-1 text-sm text-white/50">A key can queue. It cannot sign. Rotate kills the old secret. Revoke stops it now.</p>
      <div className="mt-3 flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="h-11 min-w-0 flex-1 rounded-full bg-black/40 px-4 text-sm outline-none" />
        <button type="button" disabled={busy !== ""} onClick={() => void issue()} className="h-11 shrink-0 rounded-full bg-[#d6ff3a] px-4 text-sm font-semibold text-black disabled:opacity-40">
          {busy === "new" ? "Issuing" : "New key"}
        </button>
      </div>
      <ul className="mt-3">
        {shown.map((row) => {
          const secret = local.find((item) => item.id === row.id || item.prefix === row.prefix);
          return (
            <li key={row.id || row.prefix} className="border-t border-white/10 py-3 first:border-t-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-semibold">{row.name}</p>
                <p className="font-mono text-[11px] text-white/40">{row.prefix}</p>
              </div>
              <p className="mt-0.5 text-[12px] text-white/40">{row.used ? `Used ${when(row.used)}` : "Not used yet"}{row.rotated ? ` · Rotated ${when(row.rotated)}` : ""}</p>
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={!secret || busy !== ""} onClick={() => secret && void copy(secret.token)} className="h-9 rounded-full bg-white px-3 text-[12px] font-semibold text-black disabled:opacity-40">Copy</button>
                <button type="button" disabled={!secret || busy !== ""} onClick={() => secret && void issue(secret.token)} className="h-9 rounded-full border border-white/15 px-3 text-[12px] disabled:opacity-40">{busy === secret?.token ? "Rotating" : "Rotate"}</button>
                <button type="button" disabled={!row.id || busy !== ""} onClick={() => void revoke(row.id)} className="h-9 rounded-full px-3 text-[12px] text-[#ff8d9a] disabled:opacity-40">Revoke</button>
              </div>
            </li>
          );
        })}
      </ul>
      {!shown.length ? <p className="mt-3 text-sm text-white/40">{owner ? "No key on this wallet yet." : "Connect the wallet that will sign."}</p> : null}
    </section>
  );
}

export function MoreDesk() {
  const { w, usd } = useWallet();

  return (
    <div className="space-y-3 px-3 py-3 lg:px-4">
      <TabLead
        kicker="Settings"
        title="Settings"
        accent="and the profile."
        line="One place. Profile, wallets, privacy, and docs. The column keeps Wallets, not a tab for every wallet."
        live={["Profile.", "Wallets.", "Privacy.", "Docs."]}
        coming={["A login that follows you to another computer."]}
      />
      <AgentToken />
      <CashDirectory />
      <MoneyBar />
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-accent uppercase">This phone</p>
        <h2 className="mt-1 text-lg font-semibold">Notifications and verification.</h2>
        <div className="mt-3 space-y-2">
          <PhoneNotices />
          <CardLook />
          <Link to="/agents" className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3">
            <span>
              <span className="block text-sm font-semibold">Verification</span>
              <span className="block text-xs text-white/45">A quote is graded before the wallet is asked. Say verify on an agent. CLEARS is not a fill. This does not turn off.</span>
            </span>
            <span className="text-accent">→</span>
          </Link>
        </div>
      </section>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] px-5 py-4">
        <Link to="/changelog" className="text-[11px] tracking-[0.16em] text-accent uppercase">
          Senda {RELEASE}
        </Link>
        <ul className="mt-2 space-y-1 text-sm text-white/60">
          {RELEASE_NOTES.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
      <Link to="/profile" className="flex items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-[#10131c] px-5 py-4">
        <span>
          <span className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Profile</span>
          <span className="mt-1 block text-xl font-semibold">{w.tag}</span>
          <span className="mt-1 block text-sm text-muted">This is the profile inside settings. The travel line is its own tab.</span>
        </span>
        <span className="text-accent">→</span>
      </Link>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Settings</p>
        <h2 className="mt-1 text-lg font-semibold">Profile, wallets, privacy, docs.</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {SETTINGS.map((row) => (
            <li key={row.to}>
              <Link to={row.to} className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3">
                <span>
                  <span className="block text-sm font-semibold">{row.label}</span>
                  <span className="block text-xs text-white/45">{row.hint}</span>
                </span>
                <span className="text-accent">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Hosting</p>
        <h2 className="mt-1 text-lg font-semibold">This site stays Senda.</h2>
        <p className="mt-2 text-sm text-white/60">The live address is senda.pocketnova.app. The host adds a remix pill after the page loads. Senda takes that pill off. Publishing again is what ships that.</p>
        <p className="mt-2 text-sm text-white/60">Phantom is the lead. Opening the page does not connect every wallet. A tap opens the one you chose. Asking on a loop is what reloaded the page inside the wallet.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to="/wallets" className="inline-flex min-h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Wallets</Link>
          <Link to="/legal" className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-4 text-sm font-semibold">Privacy</Link>
          <Link to="/docs" className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-4 text-sm font-semibold">Docs</Link>
        </div>
      </section>
      <OfferingBook />
      <section className="grid gap-3 lg:grid-cols-3">
        <article className="rounded-[22px] border border-white/10 bg-[#10131c] p-5 sm:p-8">
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Wallets</p>
          <h2 className="mt-2 text-3xl tracking-tight">The address that signs</h2>
          <p className="mt-2 text-sm text-muted">Senda only keeps the address. {w.links.length} connected.</p>
          {w.links.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {w.links.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-[#10131c] px-4 py-4 text-sm">
                  <span className="font-semibold">{l.label}</span>
                  <span className="font-mono text-sm text-subtle">{shortPk(l.address)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-subtle">None connected.</p>
          )}
          <div className="mt-4"><WalletPicker /></div>
          <Link to="/wallet" className="mt-4 inline-flex min-h-14 items-center rounded-full bg-accent px-6 text-base font-semibold text-accent-fg">
            Open wallet
          </Link>
        </article>

        <article className="rounded-[22px] border border-white/10 bg-[#10131c] p-5 sm:p-8">
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Cash</p>
          <h2 className="mt-2 font-mono text-5xl tabular-nums">{formatMoney(usd)}</h2>
          <p className="mt-2 text-sm text-muted">Same cash. Add it, send it, or hold another currency.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Pocket k="USD" v={formatMoney(w.balances.USD)} />
            <Pocket k="USDC" v={formatMoney(w.balances.USDC ?? 0, "USDC")} />
            <Pocket k="SOL" v={formatMoney(w.balances.SOL, "SOL")} />
            <Pocket k="Cards" v={String(w.cards.length)} />
          </div>
          <ul className="mt-4 space-y-2">
            {CASH.map((l) => (
              <li key={l.label}>
                <Link to={l.to} className="flex min-h-14 items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-[#10131c] px-4 py-3">
                  <span>
                    <span className="block text-sm font-semibold">{l.label}</span>
                    <span className="block text-xs text-muted">{l.hint}</span>
                  </span>
                  <span className="text-accent">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </article>

        <article className="rounded-[22px] border border-white/10 bg-[#10131c] p-5 sm:p-8">
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Privacy</p>
          <h2 className="mt-2 text-3xl tracking-tight">Privacy</h2>
          <p className="mt-2 text-sm text-muted">The key stays in the wallet. The ledger on this device stays on this device. A signed transfer stays on Solana.</p>
          <div className="mt-5 flex flex-col gap-2">
            <Link to="/legal" className="inline-flex min-h-14 items-center justify-center rounded-full bg-accent px-6 text-base font-semibold text-accent-fg">
              Privacy
            </Link>
            <Link to="/login" className="inline-flex min-h-14 items-center justify-center rounded-full border border-white/15 px-6 text-base font-semibold">
              Sign in to keep this wallet
            </Link>
          </div>
        </article>
      </section>
      <header className="rounded-[22px] border border-white/10 bg-[#10131c] p-6 lg:p-8">
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Account</p>
        <h1 className="mt-3 max-w-3xl text-4xl leading-[1.05] tracking-tight lg:text-5xl">
          {w.tag}. <span className="text-accent">One account.</span>
        </h1>
        <p className="mt-4 font-mono text-4xl tabular-nums lg:text-5xl">{formatMoney(usd)}</p>
        <p className="mt-3 max-w-xl text-sm text-muted">One account. Cash, cards, cover, and the wallet that signs a PreStock.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link to="/legal" className="inline-flex min-h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg">Privacy</Link>
          <Link to="/login" className="inline-flex min-h-11 items-center rounded-full border border-white/15 px-5 text-sm font-semibold">Sign in to keep this wallet</Link>
        </div>
      </header>
      <FilmBand poster="/images/hero.jpg" label="One account." />

      <section className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
          <h2 className="text-lg">How cash is addressed</h2>
          <p className="mt-1 text-sm text-muted">The wallet that signs. There is no account number and no routing number.</p>
          <dl className="mt-3 space-y-2 text-sm">
            {w.senda ? <Rail k="Senda" v={shortPk(w.senda.pubkey)} /> : null}
            <Rail k="Swaps" v="Jupiter. No Senda program." />
          </dl>
          <p className="mt-3 text-xs text-subtle">{w.policies.length} covers · {w.vaults.length} vaults</p>
        </div>
        <div className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
          <h2 className="text-lg">Also on this account</h2>
          <ul className="mt-3 space-y-2">
            {ALSO.map((l) => (
              <li key={l.label}>
                <Link to={l.to} className="flex items-center justify-between gap-3 rounded-2xl bg-black/40 px-3 py-3">
                  <span>
                    <span className="block text-sm font-semibold">{l.label}</span>
                    <span className="block text-xs text-muted">{l.hint}</span>
                  </span>
                  <span className="font-mono text-xs text-subtle">
                    {l.to === "/cards" ? w.cards.length : l.to === "/cover" ? w.policies.length : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

function Pocket({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl bg-black/40 px-3 py-3">
      <p className="text-xs text-subtle">{k}</p>
      <p className="mt-1 font-mono text-xl">{v}</p>
    </div>
  );
}

function Rail({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-subtle">{k}</dt>
      <dd className="break-all font-mono text-xs">{v}</dd>
    </div>
  );
}
