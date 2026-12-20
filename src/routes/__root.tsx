import { useEffect, type CSSProperties } from "react";
import { installSendBuffer } from "@/lib/buffer-polyfill";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { WalletProvider } from "@/lib/wallet-context";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { Onboard } from "@/components/onboard";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";

const APP_NAME = "Senda";

installSendBuffer();

function Intro() {
  useEffect(() => {
    const hold = document.getElementById("senda-door");
    const still = document.getElementById("senda-door-film") as HTMLImageElement | null;
    const video = document.getElementById("senda-door-video") as HTMLVideoElement | null;
    const key = "senda.door.v7";
    if (!hold || window.__sendaDoorBound) return;
    window.__sendaDoorBound = true;
    let skip = false;
    try {
      skip = /Phantom/i.test(navigator.userAgent) || sessionStorage.getItem(key) === "1" || window.location.pathname.startsWith("/c/");
    } catch {
      skip = false;
    }
    const sound = new Audio("/intro.m4a");
    let closed = false;
    let started = false;
    const close = () => {
      if (closed) return;
      closed = true;
      try {
        sessionStorage.setItem(key, "1");
      } catch {
        /* storage can be blocked */
      }
      document.documentElement.classList.add("senda-door-off");
      sound.pause();
      if (video) video.pause();
      hold.remove();
    };
    if (skip) {
      close();
      return;
    }
    document.getElementById("senda-door-enter")?.addEventListener("click", (event) => {
      event.preventDefault();
      close();
    });
    const begin = () => {
      if (started || closed) return;
      started = true;
      sound.play().catch(() => undefined);
    };
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    if (wide && video) {
      video.preload = "auto";
      video.src = "/intro.mp4";
      video.muted = true;
      const startVideo = () => {
        begin();
        void video.play().catch(() => undefined);
      };
      video.addEventListener("ended", close, { once: true });
      video.addEventListener(
        "error",
        () => {
          if (still) still.style.setProperty("display", "block", "important");
          begin();
          window.setTimeout(close, 11000);
        },
        { once: true },
      );
      video.load();
      startVideo();
      window.setTimeout(close, 16000);
      return;
    }
    if (!still) {
      close();
      return;
    }
    const startStill = () => {
      begin();
      window.setTimeout(close, 11000);
    };
    if (still.complete && still.naturalWidth > 0) startStill();
    else still.addEventListener("load", startStill, { once: true });
  }, []);
  return (
    <div id="senda-door">
      <video id="senda-door-video" poster="/intro-poster.jpg" muted playsInline preload="none" />
      <img id="senda-door-film" src="/intro.webp?v=3" alt="" />
      <button id="senda-door-enter" type="button">
        Enter
      </button>
    </div>
  );
}

function StripHostPill() {
  useEffect(() => {
    const strip = () => {
      document.querySelectorAll("[data-created-with-grok-banner],[data-created-with-grok-spacer]").forEach((el) => el.remove());
      document.getElementById("grok-app-builder-extensions-css")?.remove();
    };
    strip();
    const watch = new MutationObserver(strip);
    watch.observe(document.head, { childList: true });
    watch.observe(document.body, { childList: true });
    return () => watch.disconnect();
  }, []);
  return null;
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      { name: "application-name", content: APP_NAME },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      {
        name: "description",
        content: "Senda is the Solana money desk. Swap, send USDC, and read the dollar in pesos and reais. The wallet signs.",
      },
      { property: "og:title", content: "Senda" },
      { property: "og:description", content: "The desk for the wallet you already have. Solana, USDC, pesos, reais." },
      { property: "og:image", content: "/og.jpg" },
      { property: "og:locale", content: "en_US" },
      { property: "og:locale:alternate", content: "es_MX" },
      { name: "theme-color", content: "#05050a" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Space+Grotesk:wght@500;600;700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "alternate", hrefLang: "en", href: "/" },
      { rel: "alternate", hrefLang: "es-MX", href: "/start" },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: () => (
    <html lang="en" className="antialiased" style={{ background: "#000" }} suppressHydrationWarning>
      <head>
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html{background:#000!important;color-scheme:dark}html,body{background:#000}#senda-door,#senda-door-live{position:fixed;inset:0;z-index:2147483000;background:#000}#senda-door-video,#senda-door-film{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;pointer-events:none}#senda-door-video::-webkit-media-controls,#senda-door-video::-webkit-media-controls-panel,#senda-door-video::-webkit-media-controls-play-button,#senda-door-video::-webkit-media-controls-start-playback-button,#senda-door-video::-webkit-media-controls-overlay-play-button{display:none!important;opacity:0!important;-webkit-appearance:none!important;pointer-events:none!important}@media (min-width:1024px){#senda-door{background:#000 url('/intro-poster.jpg') center/cover no-repeat!important}#senda-door-film{display:none!important}#senda-door-video{display:block!important}}@media (max-width:1023px){#senda-door-video{display:none!important}}#senda-door-enter{position:absolute;left:50%;bottom:max(1.25rem,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2;height:44px;padding:0 22px;border:0;border-radius:999px;background:#d6ff3a;color:#000;font:600 14px/1 -apple-system,BlinkMacSystemFont,sans-serif}html:not(.senda-door-off) body:has(#senda-door)>*:not(#senda-door){visibility:hidden!important}html.senda-door-off #senda-door,html.senda-door-off #senda-door-live{display:none!important}",
          }}
        />
        <link rel="preload" href="/intro.webp?v=3" as="image" media="(max-width: 1023px)" fetchPriority="high" />
        <link rel="preload" href="/intro.mp4" as="video" media="(min-width: 1024px)" fetchPriority="high" />
        <link rel="preload" href="/intro.m4a" as="audio" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var path=location.pathname||"";if(path.indexOf("/c/")===0||(location.hash&&location.hash.length>40))sessionStorage.setItem("senda.claim.href",location.href);if(/Phantom/i.test(navigator.userAgent||"")||sessionStorage.getItem("senda.door.v7")==="1"||path.indexOf("/c/")===0)document.documentElement.classList.add("senda-door-off")}catch(e){}})();`,
          }}
        />
        <HeadContent />
      </head>
      <body className="bg-bg text-fg" style={{ background: "#000", margin: 0 }}>
        <Intro />
        <PreviewHostBridge />
        <StripHostPill />
        <Onboard />
        <AuthProvider>
          <WalletProvider>
            <Outlet />
          </WalletProvider>
        </AuthProvider>
        <Toaster
          theme="dark"
          position="top-center"
          offset="max(12px, env(safe-area-inset-top))"
          toastOptions={{
            className: "senda-notice",
            style: {
              "--normal-bg": "rgba(16, 18, 16, 0.92)",
              "--normal-bg-hover": "rgba(28, 32, 26, 0.94)",
              "--normal-border": "rgba(255, 255, 255, 0.14)",
              "--normal-text": "#f5f7fb",
              "--border-radius": "18px",
            } as CSSProperties,
          }}
        />
        <script async src="https://js.stripe.com/dahlia/stripe.js" />
        <Scripts />
      </body>
    </html>
  ),
});
