import { createFileRoute, Link } from "@tanstack/react-router";

const MARKS = [
  { src: "/logos/spacex.png", name: "SpaceX" },
  { src: "/logos/openai.png", name: "OpenAI" },
  { src: "/logos/anthropic.png", name: "Anthropic" },
  { src: "/logos/xai.png", name: "xAI" },
  { src: "/logos/kalshi.png", name: "Kalshi" },
  { src: "/logos/polymarket.png", name: "Polymarket" },
];

export const Route = createFileRoute("/start")({
  head: () => ({
    meta: [
      { title: "Senda · México y Brasil" },
      {
        name: "description",
        content: "Senda es el escritorio de dinero en Solana. Cambias, envías USDC y ves el dólar en pesos y en reales. La cartera firma.",
      },
      { property: "og:title", content: "Senda" },
      { property: "og:description", content: "El escritorio para la cartera que ya tienes. Solana. USDC. Pesos. Reales." },
      { property: "og:locale", content: "es_MX" },
      { property: "og:image", content: "/og.jpg" },
    ],
    links: [
      { rel: "alternate", hrefLang: "es-MX", href: "/start" },
      { rel: "alternate", hrefLang: "en", href: "/" },
    ],
  }),
  component: Start,
});

function Start() {
  return (
    <main className="min-h-screen bg-[#07080c] text-white">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col justify-between px-5 py-8">
        <header className="flex items-center justify-between">
          <p className="text-sm font-semibold tracking-tight">Senda</p>
          <Link to="/" className="text-sm text-white/50">
            Entrar
          </Link>
        </header>
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-[#d7e36a] uppercase">Solana · USDC · MXN · BRL</p>
          <h1 className="mt-3 max-w-xl text-5xl leading-[0.95] tracking-tight">El escritorio para la cartera que ya tienes.</h1>
          <p className="mt-4 max-w-lg text-base text-white/60">
            Cambias SOL y USDC. Envías. Vendes lo que la cartera tiene. El peso y el real están en la cotización. La firma sale de Phantom.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/" className="inline-flex min-h-12 items-center rounded-full bg-[#d7e36a] px-6 text-sm font-semibold text-black">
              Abrir Senda
            </Link>
            <Link to="/payments/mexico" className="inline-flex min-h-12 items-center rounded-full border border-white/15 px-6 text-sm font-semibold">
              México
            </Link>
            <Link to="/payments/house" className="inline-flex min-h-12 items-center rounded-full border border-white/15 px-6 text-sm font-semibold">
              Brasil
            </Link>
          </div>
        </div>
        <ul className="flex gap-3 overflow-x-auto pb-2">
          {MARKS.map((mark) => (
            <li key={mark.name} className="grid size-14 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white">
              <img src={mark.src} alt={mark.name} className="size-9 object-contain" />
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
