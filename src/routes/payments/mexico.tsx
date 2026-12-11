import { createFileRoute } from "@tanstack/react-router";
import { SendView } from "@/components/desk-views";
export const Route = createFileRoute("/payments/mexico")({
  head: () => ({
    meta: [
      { title: "Senda · México" },
      { name: "description", content: "USDC en Solana, cotizado en pesos mexicanos. La cartera firma el envío." },
      { property: "og:locale", content: "es_MX" },
      { property: "og:title", content: "Senda · México" },
    ],
    links: [
      { rel: "alternate", hrefLang: "es-MX", href: "/payments/mexico" },
      { rel: "alternate", hrefLang: "en", href: "/" },
    ],
  }),
  component: Page,
});

function Page() {
  return <SendView page="mexico" />;
}
