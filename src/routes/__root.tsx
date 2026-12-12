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
      { rel: "preload", href: "/intro.mp4?v=12", as: "video" },
      { rel: "alternate", hrefLang: "en", href: "/" },
      { rel: "alternate", hrefLang: "es-MX", href: "/start" },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
    scripts: [{ src: "https://js.stripe.com/dahlia/stripe.js" }],
  }),
  component: () => (
    <html lang="en" className="antialiased" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var KEY="senda.door.v2";document.documentElement.style.background="#000";if(window.__sendaDoorBoot)return;window.__sendaDoorBoot=1;try{if(sessionStorage.getItem(KEY)==="1"){document.documentElement.classList.add("senda-door-off");return}}catch(e){}if(document.getElementById("senda-door"))return;var hold=document.createElement("div");hold.id="senda-door";hold.setAttribute("data-senda-door","");hold.style.cssText="position:fixed;inset:0;z-index:2147483000;background:#000";var plate=document.createElement("div");plate.style.cssText="position:absolute;inset:0;z-index:1;background:#000";var v=document.createElement("video");v.id="senda-door-video";v.muted=true;v.defaultMuted=true;v.playsInline=true;v.autoplay=true;v.loop=false;v.setAttribute("muted","");v.setAttribute("autoplay","");v.setAttribute("playsinline","");v.setAttribute("webkit-playsinline","true");v.preload="auto";v.poster="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";v.src="/intro.mp4?v=12";v.style.cssText="position:absolute;width:2px;height:2px;left:-9999px;top:0;opacity:0;background:#000";var btn=document.createElement("button");btn.type="button";btn.textContent="Enter";btn.style.cssText="position:absolute;left:50%;bottom:max(1.25rem,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:3;height:44px;padding:0 22px;border:0;border-radius:999px;background:#d6ff3a;color:#000;font:600 14px/1 sans-serif";var closed=false;function close(){if(closed)return;closed=true;try{sessionStorage.setItem(KEY,"1")}catch(e){}document.documentElement.classList.add("senda-door-off");hold.remove()}function show(){plate.style.display="none";v.style.cssText="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;z-index:0"}btn.addEventListener("click",close);v.addEventListener("ended",close);v.addEventListener("playing",show);v.addEventListener("error",function(){v.remove()});hold.appendChild(v);hold.appendChild(plate);hold.appendChild(btn);document.documentElement.appendChild(hold);var play=v.play();if(play&&play.catch)play.catch(function(){});setTimeout(function(){if(!closed&&v.readyState<2)v.remove()},20000)})();`,
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: "html:not(.senda-door-off),html:not(.senda-door-off) body{background:#000!important}html:not(.senda-door-off) body{visibility:hidden!important}html:not(.senda-door-off) #senda-door,html:not(.senda-door-off) #senda-door *{visibility:visible!important}",
          }}
        />
      </head>
      <body className="bg-bg text-fg">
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
        <Scripts />
      </body>
    </html>
  ),
});
