import { useEffect, useState } from "react";
import { FLOOR_STICKERS, HOUSE_BADGES, readKit, writeKit, type ProfileKit } from "@/lib/profile-kit";
import { cn } from "@/lib/utils";
import { PROFILE_MOTIONS } from "@/lib/profile-motion";

/** Profile picture, house badges, a sticker for the next swap, and one the person makes. */
export function BadgeBoard() {
  const [kit, setKit] = useState<ProfileKit>({ badge: HOUSE_BADGES[0].src, stickers: [], made: [] });

  useEffect(() => {
    setKit(readKit());
  }, []);

  function save(next: ProfileKit) {
    setKit(writeKit(next));
  }

  function onFile(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > 350_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || "");
      if (!src.startsWith("data:image/")) return;
      save({ ...kit, badge: src, made: [src, ...kit.made.filter((row) => row !== src)] });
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
      <div className="mt-4">
        <p className="text-xs font-semibold text-white/75">Motion portraits</p>
        <div className="mt-2 grid grid-cols-3 gap-2" aria-label="Motion portraits">
          {PROFILE_MOTIONS.map((motion) => (
            <button
              key={motion.id}
              type="button"
              aria-pressed={kit.badge === motion.poster}
              onClick={() => save({ ...kit, badge: motion.poster })}
              className={cn(
                "min-w-0 overflow-hidden rounded-xl border text-left focus-visible:outline-2 focus-visible:outline-offset-2",
                kit.badge === motion.poster ? "border-[#d7e36a]" : "border-white/15",
              )}
            >
              <img src={motion.poster} alt="" loading="lazy" className="aspect-square w-full object-cover" />
              <span className="block px-2 py-2 text-xs font-semibold">{motion.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-white/55">Saved on this device. Tap Play on your profile to see it move.</p>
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
