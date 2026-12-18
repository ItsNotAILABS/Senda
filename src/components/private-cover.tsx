import { useEffect, useState } from "react";
import { PhonePassport } from "@/components/phone-passport";
import { coverDesk, privacyOn, setPrivacy } from "@/lib/privacy";
import { sealOpen } from "@/lib/seal";
import { cn } from "@/lib/utils";

/** Shown is the public wallet. Private covers this phone until its key is open. */
export function PrivateCover({ askKey = false, wide = false }: { askKey?: boolean; wide?: boolean }) {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => {
      setOn(privacyOn());
      setOpen(sealOpen());
    };
    sync();
    window.addEventListener("senda-privacy", sync);
    window.addEventListener("senda-seal", sync);
    return () => {
      window.removeEventListener("senda-privacy", sync);
      window.removeEventListener("senda-seal", sync);
    };
  }, []);

  return (
    <div className="mt-3">
      <div className={wide ? "grid grid-cols-2 gap-1 rounded-full bg-black/40 p-1 ring-1 ring-white/10" : "inline-flex rounded-full bg-black/40 p-0.5 ring-1 ring-white/10"}>
        <button type="button" onClick={() => setPrivacy(false)} className={cn(wide ? "min-h-10 rounded-full text-sm font-semibold" : "h-7 rounded-full px-3 text-[12px] font-semibold", !on ? "bg-white text-black" : "text-white/55")}>
          Shown
        </button>
        <button type="button" onClick={() => setPrivacy(true)} className={cn(wide ? "min-h-10 rounded-full text-sm font-semibold" : "h-7 rounded-full px-3 text-[12px] font-semibold", on ? "bg-[#d6ff4a] text-black" : "text-white/55")}>
          Private
        </button>
      </div>
      {on ? (
        <p className="mt-2 text-[12px] leading-snug text-white/50">
          {open
            ? "This phone can see the balance. The chain still shows the wallet."
            : "Amounts stay off this phone until you open the key. The chain still shows the wallet."}
        </p>
      ) : null}
      {on && askKey && !open ? (
        <div className="mt-3">
          <PhonePassport compact />
        </div>
      ) : null}
    </div>
  );
}

/** True after mount when private is on and the phone key is locked. */
export function useCover(): boolean {
  const [cover, setCover] = useState(false);
  useEffect(() => {
    const sync = () => setCover(coverDesk());
    sync();
    window.addEventListener("senda-privacy", sync);
    window.addEventListener("senda-seal", sync);
    return () => {
      window.removeEventListener("senda-privacy", sync);
      window.removeEventListener("senda-seal", sync);
    };
  }, []);
  return cover;
}
