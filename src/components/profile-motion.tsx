import { useState } from "react";
import { profileMotionFor } from "@/lib/profile-motion";

/** Starts only on request: no animation/download on load, even for motion badges. */
export function ProfileMotion({ badge }: { badge: string }) {
  const motion = profileMotionFor(badge);
  const [playing, setPlaying] = useState(false);
  return (
    <div className="grid shrink-0 justify-items-center gap-1">
      <span className="size-16 overflow-hidden rounded-2xl bg-[#16131b]">
        {motion && playing ? (
          <video
            autoPlay
            muted
            playsInline
            loop
            disablePictureInPicture
            poster={motion.poster}
            src={motion.video}
            onError={() => setPlaying(false)}
            className="size-full object-cover"
            aria-label={motion.name + " profile animation"}
          />
        ) : (
          <img src={badge} alt="" className="size-full object-cover" />
        )}
      </span>
      {motion ? (
        <button
          type="button"
          aria-pressed={playing}
          aria-label={playing ? "Stop profile animation" : "Play profile animation"}
          onClick={() => setPlaying((on) => !on)}
          className="min-h-11 rounded-full border border-white/15 px-2 text-xs font-semibold hover:border-white/40"
        >
          {playing ? "Stop" : "Play"}
        </button>
      ) : null}
    </div>
  );
}
