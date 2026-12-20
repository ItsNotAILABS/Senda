import { useEffect, useState } from "react";

export type Lang = "en" | "es";

const DICT = {
  en: {
    title: "Global",
    line: "A rail runs only when its key answers. Nothing here is a balance.",
    off: "Not connected",
    on: "Key is set",
    gate1: "The key stays on this phone.",
    gate2: "A wallet you already have still signs.",
    gate3: "No password. No account on a server.",
    open: "Open the desk",
    back: "Back",
    signIn: "Sign in",
    haveWallet: "I already have a wallet",
    newWallet: "New wallet on this phone",
    look: "Look around",
    wall: "A new key stays on this phone. The wallet you already use signs the same way it always has.",
    langName: "English",
  },
  es: {
    title: "Global",
    line: "Un riel responde solo si su clave existe. Nada de esto es un saldo.",
    off: "Sin conexión",
    on: "La clave está puesta",
    gate1: "La clave se queda en este teléfono.",
    gate2: "Una billetera que ya tienes sigue firmando.",
    gate3: "Sin contraseña. Sin cuenta en un servidor.",
    open: "Abrir el escritorio",
    back: "Atrás",
    signIn: "Entrar",
    haveWallet: "Ya tengo una billetera",
    newWallet: "Nueva billetera en este teléfono",
    look: "Solo mirar",
    wall: "Una clave nueva se queda en este teléfono. La billetera que ya usas firma igual que siempre.",
    langName: "Español",
  },
} as const;

export function readLang(): Lang {
  if (typeof window === "undefined") return "en";
  return window.localStorage.getItem("senda.lang") === "es" ? "es" : "en";
}

export function writeLang(lang: Lang) {
  window.localStorage.setItem("senda.lang", lang);
  window.dispatchEvent(new Event("senda-lang"));
}

export function useLang() {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    const pull = () => setLang(readLang());
    pull();
    window.addEventListener("senda-lang", pull);
    return () => window.removeEventListener("senda-lang", pull);
  }, []);
  return { lang, t: DICT[lang], setLang: writeLang };
}
