import { useEffect, useRef, useState, type CSSProperties } from "react";
import { installSendBuffer } from "@/lib/buffer-polyfill";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { WalletProvider } from "@/lib/wallet-context";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { Onboard } from "@/components/onboard";
import { FillPaint } from "@/components/fill-paint";
import { Toaster } from "sonner";
import appCss from "../styles.css?url";

const APP_NAME = "Senda";

installSendBuffer();

function Intro({ onDone }: { onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let dead = false;
    const finish = () => {
      if (dead) return;
      dead = true;
      done.current();
    };
    if (document.documentElement.getAttribute("data-door") === "off") {
      finish();
      return;
    }
    const obs = new MutationObserver(() => {
      if (document.documentElement.getAttribute("data-door") === "off") finish();
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-door"] });
    return () => {
      dead = true;
      obs.disconnect();
    };
  }, []);
  return (
    <div id="senda-door" aria-hidden="true">
      <div className="senda-mark">
        <p className="senda-word">Senda</p>
        <div className="senda-rule" />
        <p className="senda-sub">You sign</p>
      </div>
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
      { name: "viewport", content: "width=device-width, initial-scale=1, interactive-widget=resizes-content" },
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
  component: function Root() {
    const [door, setDoor] = useState(false);
    return (
    <html lang="en" className={door ? "antialiased" : "antialiased senda-door-off"} style={{ background: "#000" }} suppressHydrationWarning>
      <head>
        <style
          dangerouslySetInnerHTML={{
            __html:
              "html{background:#000!important;color-scheme:dark}html,body{background:#000}#senda-door{position:fixed;inset:0;z-index:2147483000;background:#000}#senda-door-film{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;pointer-events:none}#senda-door-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;pointer-events:none}#senda-door-video::-webkit-media-controls,#senda-door-video::-webkit-media-controls-panel,#senda-door-video::-webkit-media-controls-play-button,#senda-door-video::-webkit-media-controls-start-playback-button,#senda-door-video::-webkit-media-controls-overlay-play-button{display:none!important;opacity:0!important;-webkit-appearance:none!important;pointer-events:none!important}@media (max-width:1023px){#senda-door-video{display:block!important}}html.senda-door-vid #senda-door-film{display:none!important}#senda-door-enter{position:absolute;left:50%;bottom:max(1.25rem,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2;height:44px;padding:0 22px;border:0;border-radius:999px;background:#d6ff3a;color:#000;font:600 14px/1 -apple-system,BlinkMacSystemFont,sans-serif}html[data-door=off] #senda-door,html.senda-door-off #senda-door{display:none!important}",
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var html=document.documentElement;function shut(){html.setAttribute("data-door","off");html.classList.add("senda-door-off");}window.__sendaShut=shut;try{var path=location.pathname||"";if(path.indexOf("/c/")===0||(location.hash&&location.hash.length>40))sessionStorage.setItem("senda.claim.href",location.href);}catch(e){}shut();})();`,
          }}
        />
        <link rel="preconnect" href="https://js.stripe.com" />
        <link rel="preconnect" href="https://checkout.stripe.com" />
        <HeadContent />
      </head>
      <body className="bg-bg text-fg" style={{ background: "#000", margin: 0 }}>
        {door ? <Intro onDone={() => setDoor(false)} /> : null}
        <PreviewHostBridge />
        <StripHostPill />
        <Onboard />
        <AuthProvider>
          <WalletProvider>
            <Outlet />
            <FillPaint />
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
    );
  },
});
