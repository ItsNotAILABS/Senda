import { useEffect, useLayoutEffect, type CSSProperties } from "react";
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

function DoorLock() {
  useLayoutEffect(() => {
    try {
      if (sessionStorage.getItem("senda.door.v3") !== "1") return;
      document.documentElement.classList.add("senda-door-off");
      const hold = document.getElementById("senda-door");
      const video = document.getElementById("senda-door-video") as HTMLVideoElement | null;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      hold?.remove();
    } catch {
      /* storage can be blocked */
    }
  }, []);
  return null;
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
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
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
    <html lang="en" className="antialiased" suppressHydrationWarning>
      <head>
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html{background:#000!important;color-scheme:dark}html,body{background:#000}#senda-door{position:fixed;inset:0;z-index:2147483000;background:#000}#senda-door-video,#senda-door-still{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}#senda-door-still{display:none}#senda-door-enter{position:absolute;left:50%;bottom:max(1.25rem,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2;height:44px;padding:0 22px;border:0;border-radius:999px;background:#d6ff3a;color:#000;font:600 14px/1 -apple-system,BlinkMacSystemFont,sans-serif}html:not(.senda-door-off) body:has(#senda-door)>*:not(#senda-door){visibility:hidden!important}html.senda-door-off #senda-door{display:none!important}",
          }}
        />
        <link rel="preload" href="/intro.mp4?v=15" as="video" fetchPriority="high" />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var KEY="senda.door.v3";function bury(){var root=document.documentElement;root.classList.add("senda-door-off");var hold=document.getElementById("senda-door");var v=document.getElementById("senda-door-video");if(v){try{v.pause();v.removeAttribute("src");v.load()}catch(e){}}if(hold)hold.remove()}function arm(){if(window.__sendaDoorWatch)return;window.__sendaDoorWatch=1;var target=document.body||document.documentElement;new MutationObserver(function(){try{if(sessionStorage.getItem(KEY)==="1")bury()}catch(e){}}).observe(target,{childList:true,subtree:true})}try{if(sessionStorage.getItem(KEY)==="1"){document.documentElement.classList.add("senda-door-off");arm();if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bury);else bury();return}}catch(e){}function boot(){var hold=document.getElementById("senda-door");var v=document.getElementById("senda-door-video");var btn=document.getElementById("senda-door-enter");var still=document.getElementById("senda-door-still");if(!hold||!v||!btn||window.__sendaDoorBoot)return;window.__sendaDoorBoot=1;var closed=false;function close(){if(closed)return;closed=true;try{sessionStorage.setItem(KEY,"1")}catch(e){}arm();bury()}function kick(){if(closed||v.currentTime>0.2)return;var p=v.play();if(p&&p.catch)p.catch(function(){if(still)still.style.display="block"})}btn.addEventListener("click",function(e){e.preventDefault();e.stopPropagation();close()});v.addEventListener("ended",close);v.addEventListener("playing",function(){if(still)still.style.display="none"});hold.addEventListener("pointerdown",function(e){if(e.target===btn)return;kick()});kick()}if(document.getElementById("senda-door-video"))boot();else document.addEventListener("DOMContentLoaded",boot)})();`,
          }}
        />
        <HeadContent />
      </head>
      <body className="bg-bg text-fg">
        <div id="senda-door">
          <video
            id="senda-door-video"
            src="/intro.mp4?v=15"
            poster="/intro-poster.jpg"
            autoPlay
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            {...{ "webkit-playsinline": "true" }}
          />
          <img id="senda-door-still" src="/intro-still.jpg" alt="" />
          <button id="senda-door-enter" type="button">
            Enter
          </button>
        </div>
        <DoorLock />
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
