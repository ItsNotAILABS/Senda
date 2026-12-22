import { useEffect, useLayoutEffect, useState } from "react";
import { Fingerprint, ArrowLeft } from "lucide-react";
import { loadWallet, saveWallet, linkChain } from "@/lib/wallet";
import { unlockSeal } from "@/lib/seal";
import { claimScreen } from "@/lib/desk-bind";
import { connectWallet, type WalletId } from "@/lib/wallets";
import { useLang } from "@/lib/i18n";
import {
  createPassphrasePassport,
  createPhonePassport,
  passportMeta,
  passportSolana,
  passportUnlocked,
  unlockPassphrasePassport,
  unlockPhonePassport,
} from "@/lib/passport";

const HAVE: { id: WalletId; name: string }[] = [
  { id: "phantom", name: "Phantom" },
  { id: "solflare", name: "Solflare" },
  { id: "backpack", name: "Backpack" },
  { id: "okx", name: "OKX" },
  { id: "trust", name: "Trust" },
  { id: "coinbase-sol", name: "Coinbase" },
];

const RAIN = ["01", "SENDA", "10", "φ", "ア", "カ", "7F", "USDC", "キ", "0x", "ソ", "11"];

function seatPhone() {
  const address = passportSolana();
  if (!address) return;
  claimScreen(address);
  const next = linkChain(loadWallet(), address, "This phone", "solana");
  if (!("error" in next)) saveWallet(next);
  window.dispatchEvent(new Event("senda-seal"));
}

function doorOpen() {
  try {
    return sessionStorage.getItem("senda.gate.v3") === "1";
  } catch {
    return false;
  }
}

/** Phone door, or the wallet they already use. */
export function Onboard() {
  const [phase, setPhase] = useState<"off" | "rain" | "wall" | "pin" | "wallets" | "in">("off");
  const [pinFor, setPinFor] = useState<"create" | "open">("open");
  const [pin, setPin] = useState("");
  const [note, setNote] = useState("");
  const [line, setLine] = useState(0);
  const [busy, setBusy] = useState(false);
  const [openedAddr, setOpenedAddr] = useState("");
  const { lang, t, setLang } = useLang();

  useLayoutEffect(() => {
    if (passportUnlocked() || doorOpen()) return;
    setPhase("rain");
    const timer = window.setTimeout(() => setPhase("wall"), 5600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (phase !== "rain") return;
    const timer = window.setInterval(() => setLine((n) => (n + 1) % 3), 1600);
    return () => window.clearInterval(timer);
  }, [phase]);

  function lookAround() {
    try {
      sessionStorage.setItem("senda.door", "guest");
      sessionStorage.setItem("senda.gate.v3", "1");
    } catch {
      /* the desk still opens for this visit */
    }
    setPhase("off");
  }

  function reveal(address: string) {
    setOpenedAddr(address);
    setPhase("in");
    window.setTimeout(() => setPhase("off"), 1300);
  }

  function opened() {
    seatPhone();
    try {
      sessionStorage.setItem("senda.door", "phone");
      sessionStorage.setItem("senda.gate.v3", "1");
    } catch {
      /* the visit still opened */
    }
    reveal(passportSolana());
  }

  async function signIn() {
    setBusy(true);
    setNote("");
    try {
      const meta = passportMeta();
      if (!meta) throw new Error("No wallet on this phone yet. Create one, or use the wallet you already have.");
      if (meta.wrap === "pass") {
        setPinFor("open");
        setPhase("pin");
        return;
      }
      await unlockPhonePassport();
      opened();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "The phone did not approve.");
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setBusy(true);
    setNote("");
    try {
      if (passportMeta()) throw new Error("This phone already has a wallet. Sign in.");
      await createPhonePassport();
      opened();
    } catch (e) {
      const message = e instanceof Error ? e.message : "The phone did not create a key.";
      if (/passphrase|did not return a key/i.test(message)) {
        setPinFor("create");
        setPhase("pin");
        setNote("");
      } else setNote(message);
    } finally {
      setBusy(false);
    }
  }

  async function usePin() {
    setBusy(true);
    setNote("");
    try {
      if (pin.trim().length < 6) throw new Error("Use at least 6 characters.");
      if (pinFor === "create") await createPassphrasePassport(pin.trim());
      else await unlockPassphrasePassport(pin.trim());
      setPin("");
      opened();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "That PIN did not open it.");
    } finally {
      setBusy(false);
    }
  }

  async function useWallet(id: WalletId) {
    setBusy(true);
    setNote("");
    try {
      const linked = await connectWallet(id);
      const kind = linked.chain === "evm" ? "evm" : linked.label === "Phantom" ? "phantom" : "solana";
      const next = linkChain(loadWallet(), linked.address, linked.label, kind);
      if ("error" in next) throw new Error(next.error);
      saveWallet(next);
      claimScreen(linked.address);
      if (linked.chain === "solana") void unlockSeal(linked.address).catch(() => undefined);
      try {
        sessionStorage.setItem("senda.door", "wallet");
        sessionStorage.setItem("senda.gate.v3", "1");
      } catch {
        /* the visit still opened */
      }
      window.dispatchEvent(new Event("senda-seal"));
      reveal(linked.address);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "That wallet did not connect.");
      setBusy(false);
    }
  }

  if (phase === "off") return null;

  const rain = (
    <div className="senda-rain" aria-hidden>
      {RAIN.map((glyph, i) => (
        <i key={glyph + i} style={{ left: `${(i + 0.4) * (100 / RAIN.length)}%`, animationDuration: `${7 + (i % 5)}s`, animationDelay: `${-i * 0.45}s` }}>
          {glyph.repeat(8)}
        </i>
      ))}
    </div>
  );

  if (phase === "rain") {
    const words = [t.gate1, t.gate2, t.gate3];
    return (
      <div className="senda-gate" role="dialog" aria-label="Senda">
        {rain}
        <div className="senda-gate-mark">
          <p className="senda-gate-kicker">01</p>
          <p className="senda-gate-word">Senda</p>
          <div className="senda-gate-rule" />
          <p className="senda-gate-sub">{words[line]}</p>
        </div>
      </div>
    );
  }

  if (phase === "in") {
    const shown = openedAddr.length > 12 ? `${openedAddr.slice(0, 4)}…${openedAddr.slice(-4)}` : openedAddr;
    return (
      <div className="senda-gate" role="dialog" aria-label="Account open">
        {rain}
        <div className="senda-gate-mark">
          <p className="senda-gate-kicker">02</p>
          <p className="senda-gate-word">Open</p>
          <div className="senda-gate-rule" />
          <p className="senda-gate-sub">{shown || "This address"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="senda-gate" role="dialog" aria-label="Open Senda">
      {rain}
      <div className="relative z-[1] flex min-h-0 flex-1 flex-col overflow-y-auto pb-24">
        {phase === "pin" || phase === "wallets" ? (
          <button type="button" onClick={() => { setPhase("wall"); setNote(""); }} className="flex items-center gap-1 text-sm text-[#9dffb0]">
            <ArrowLeft className="size-4" /> {t.back}
          </button>
        ) : <div className="h-5" />}
        <div className="flex flex-1 flex-col items-center justify-center px-2 text-center">
          <p className="font-mono text-[11px] tracking-[0.28em] text-[#39ff6a]">SENDA</p>
          <h1 className="mt-3 text-[2.1rem] leading-none font-semibold tracking-tight">{t.open}</h1>
          {phase === "pin" ? (
            <div className="mt-8 w-full max-w-sm">
              <p className="text-sm text-white/55">{pinFor === "create" ? "This phone has no biometric key. A PIN wraps it. It stays here." : "This phone wallet opens with the PIN."}</p>
              <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" autoComplete="current-password" placeholder="PIN" className="mt-4 h-14 w-full rounded-2xl border border-[#39ff6a]/30 bg-black px-4 text-center text-lg text-[#d8ffe2] outline-none" />
            </div>
          ) : phase === "wallets" ? (
            <div className="mt-8 grid w-full max-w-sm grid-cols-2 gap-2">
              {HAVE.map((row) => (
                <button key={row.id} type="button" disabled={busy} onClick={() => void useWallet(row.id)} className="h-14 rounded-2xl border border-[#39ff6a]/25 bg-black text-sm font-semibold text-[#d8ffe2] disabled:opacity-40">
                  {row.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-4 max-w-[18rem] text-[15px] leading-snug text-white/50">{t.wall}</p>
          )}
          <div className="mt-6 flex gap-2">
            <button type="button" onClick={() => setLang("en")} className={`h-8 rounded-full px-3 text-xs ${lang === "en" ? "bg-[#39ff6a] text-black" : "text-white/50"}`}>EN</button>
            <button type="button" onClick={() => setLang("es")} className={`h-8 rounded-full px-3 text-xs ${lang === "es" ? "bg-[#39ff6a] text-black" : "text-white/50"}`}>ES</button>
          </div>
        </div>
        {note ? <p className="relative mb-3 text-center text-sm text-[#ffb4b4]">{note}</p> : null}
        {phase === "pin" ? (
          <button type="button" disabled={busy} onClick={() => void usePin()} className="relative h-14 rounded-full bg-[#39ff6a] text-base font-semibold text-black disabled:opacity-50">
            {busy ? "Opening…" : pinFor === "create" ? "Create with PIN" : "Sign in"}
          </button>
        ) : phase === "wall" ? (
          <>
            <button type="button" disabled={busy} onClick={() => void signIn()} className="relative flex h-14 items-center justify-center gap-2 rounded-full bg-[#39ff6a] text-base font-semibold text-black disabled:opacity-50">
              <Fingerprint className="size-5" />
              {busy ? "…" : t.signIn}
            </button>
            <button type="button" disabled={busy} onClick={() => void create()} className="relative mt-2 h-12 rounded-full border border-[#39ff6a]/40 text-sm font-semibold text-[#d8ffe2] disabled:opacity-50">
              {busy ? "…" : t.newWallet}
            </button>
            <button type="button" disabled={busy} onClick={() => { setNote(""); setPhase("wallets"); }} className="relative mt-3 h-12 text-sm font-semibold text-white/70">
              {t.haveWallet}
            </button>
            <button type="button" disabled={busy} onClick={lookAround} className="relative mt-1 h-12 text-sm font-semibold text-white/45">
              {t.look}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}