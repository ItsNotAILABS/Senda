// Only shipped originals can resolve to video. Unknown badge URLs remain still images.
export const PROFILE_MOTIONS = [
  { id: "ultraviolet", name: "Ultraviolet", poster: "/profile-motion/ultraviolet.webp", video: "/profile-motion/ultraviolet.mp4" },
  { id: "solar-flare", name: "Solar Flare", poster: "/profile-motion/solar-flare.webp", video: "/profile-motion/solar-flare.mp4" },
  { id: "deep-current", name: "Deep Current", poster: "/profile-motion/deep-current.webp", video: "/profile-motion/deep-current.mp4" },
] as const;

export function profileMotionFor(badge: string) {
  return PROFILE_MOTIONS.find((motion) => motion.poster === badge);
}
