import { useEffect, useState } from "react";
import { FLOOR_STICKERS, HOUSE_BADGES, readKit, writeKit, type ProfileKit } from "@/lib/profile-kit";
import { saveProfile } from "@/lib/account-profile";
import { cn } from "@/lib/utils";

/** Profile picture, house badges, a sticker for the next swap, and one the person makes. */
export function BadgeBoard() {
  const [kit, setKit] = useState<ProfileKit>({ badge: HOUSE_BADGES[0].src, stickers: [], made: [] });
  const [note, setNote] = useState("");

  useEffect(() => {
    setKit(readKit());
  }, []);

  function save(next: ProfileKit) {
    setKit(writeKit(next));
    void saveProfile({ data: { badge: next.badge, stickers: next.stickers } }).catch(() => undefined);
  }

  function onFile(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) {
      setNote("That file is not a picture.");
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setNote("That picture did not open.");
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 512 / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
        const src = canvas.toDataURL("image/jpeg", 0.72);
        if (!src.startsWith("data:image/") || src.length > 380_000) {
          setNote("That picture did not fit.");
          return;
        }
        setNote("");
        save({ ...kit, badge: src, made: [src, ...kit.made.filter((row) => row !== src)] });
      };
      img.onerror = () => setNote("That picture did not open.");
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  }

  function toggleSticker(src: string) {
    const on = kit.stickers.includes(src);
    const stickers = on ? kit.stickers.filter((row) => row !== src) : [...kit.stickers, src].slice(-3);
    save({ ...kit, stickers });
  }

  const options = [
    ...HOUSE_BADGES.map((row) => ({ name: row.name, src: row.src })),
    ...kit.made.map((src, index) => ({ name: `Yours ${index + 1}`, src })),
  ];

  return (
    <section className="rounded-2xl border border-white/10 p-4">
      <div className="flex items-center gap-3">
        <img src={kit.badge} alt="" className="size-14 rounded-2xl object-cover" />
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Badge</p>
          <h2 className="text-lg font-semibold">The picture on this profile</h2>
        </div>
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {options.map((row) => (
          <button key={row.src.slice(0, 48)} type="button" onClick={() => save({ ...kit, badge: row.src })} className={cn("shrink-0 overflow-hidden rounded-xl border", kit.badge === row.src ? "border-[#d7e36a]" : "border-white/10")}>
            <img src={row.src} alt={row.name} className="size-14 object-cover" />
          </button>
        ))}
      </div>
      <label className="mt-3 inline-flex min-h-10 cursor-pointer items-center rounded-full border border-white/15 px-4 text-sm font-semibold">
        Make one
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      {note ? <p className="mt-2 text-sm text-down">{note}</p> : null}
      <p className="mt-4 font-mono text-[11px] tracking-[0.16em] text-white/40 uppercase">On the next swap</p>
      <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
        {FLOOR_STICKERS.map((row) => (
          <button key={row.id} type="button" onClick={() => toggleSticker(row.src)} className={cn("grid shrink-0 place-items-center rounded-xl border p-1", kit.stickers.includes(row.src) ? "border-[#d7e36a]" : "border-transparent")}>
            <img src={row.src} alt={row.name} className="size-12" />
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-white/45">Up to three. They show when a swap lands. They are Senda marks, not a pack copied from somewhere else.</p>
    </section>
  );
}
