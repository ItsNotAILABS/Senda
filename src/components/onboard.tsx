import { useEffect, useLayoutEffect, useState } from "react";

const KEY = "senda.door.v2";

type Phase = "wait" | "film" | "mark" | "gone";

let parked: HTMLVideoElement | null = null;

/** One element for the life of the page. A second mount must not make a second clip. */
function takeFilm(): HTMLVideoElement {
  if (parked?.isConnected) return parked;
  const found = document.getElementById("senda-door-video");
  if (found instanceof HTMLVideoElement) {
    parked = found;
    return found;
  }
  const node = document.createElement("video");
  node.id = "senda-door-video";
  node.muted = true;
  node.defaultMuted = true;
  node.playsInline = true;
  node.setAttribute("playsinline", "");
  node.setAttribute("webkit-playsinline", "true");
  node.preload = "auto";
  node.src = "/intro.mp4";
  node.style.cssText = "position:fixed;inset:0;z-index:200;width:100%;height:100%;object-fit:cover;background:#000;pointer-events:none;opacity:0";
  parked = node;
  return node;
}

export function Onboard() {
  const [phase, setPhase] = useState<Phase>("wait");

  useLayoutEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) {
      document.documentElement.classList.add("senda-door-off");
      document.getElementById("senda-door-video")?.remove();
      parked = null;
      setPhase("gone");
      return;
    }
    const node = takeFilm();
    node.style.opacity = "0";
    if (!node.isConnected) document.body.appendChild(node);
    let settled = false;
    const show = () => {
      if (settled) return;
      settled = true;
      node.style.opacity = "1";
      setPhase("film");
    };
    const skip = () => {
      if (settled) return;
      settled = true;
      try {
        window.sessionStorage.setItem(KEY, "1");
      } catch {
        /* private */
      }
      document.documentElement.classList.add("senda-door-off");
      node.remove();
      parked = null;
      setPhase("gone");
    };
    const end = () => setPhase("mark");
    node.addEventListener("playing", show);
    node.addEventListener("ended", end);
    node.addEventListener("error", skip);
    if (!node.paused && node.readyState >= 2) show();
    else {
      const play = node.play();
      if (play && typeof play.catch === "function") play.catch(() => skip());
    }
    const late = window.setTimeout(() => {
      if (node.paused || node.readyState < 2) skip();
    }, 700);
    return () => {
      window.clearTimeout(late);
      node.removeEventListener("playing", show);
      node.removeEventListener("ended", end);
      node.removeEventListener("error", skip);
    };
  }, []);

  useEffect(() => {
    if (phase !== "film") return;
    const id = window.setTimeout(() => setPhase("mark"), 12000);
    return () => window.clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== "mark") return;
    const node = document.getElementById("senda-door-video") as HTMLVideoElement | null;
    if (node) {
      node.style.transition = "opacity 0.45s ease";
      node.style.opacity = "0";
    }
    const id = window.setTimeout(() => {
      try {
        window.sessionStorage.setItem(KEY, "1");
      } catch {
        /* private */
      }
      document.documentElement.classList.add("senda-door-off");
      document.getElementById("senda-door-video")?.remove();
      parked = null;
      setPhase("gone");
    }, 700);
    return () => window.clearTimeout(id);
  }, [phase]);

  function finish() {
    try {
      window.sessionStorage.setItem(KEY, "1");
    } catch {
      /* private */
    }
    document.documentElement.classList.add("senda-door-off");
    document.getElementById("senda-door-video")?.remove();
    parked = null;
    setPhase("gone");
  }

  if (phase === "gone" || phase === "wait") return null;

  return (
    <div data-senda-door className="pointer-events-none fixed inset-0 z-[210]">
      <div
        className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black transition-opacity duration-500"
        style={{ opacity: phase === "mark" ? 1 : 0 }}
      >
        <div className="door-mark grid size-20 place-items-center rounded-[28px] bg-[#d6ff3a] text-4xl font-semibold text-black">S</div>
        <p className="door-word mt-4 text-3xl font-semibold tracking-tight text-white">Senda</p>
      </div>
      {phase === "film" ? (
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex justify-center px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={finish} className="min-h-11 rounded-full bg-[#d6ff3a] px-6 text-sm font-semibold text-black">
            Enter
          </button>
        </div>
      ) : null}
    </div>
  );
}
