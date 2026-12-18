import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { TicketFaceCard } from "@/components/ticket-share";
import { bearBag } from "@/lib/bear";

export const Route = createFileRoute("/t/$code")({
  component: FacePage,
  head: () => ({
    meta: [
      { title: "Senda ticket" },
      { name: "description", content: "A Senda bearer face. The value sits on its own address. This page does not hold the key." },
      { property: "og:title", content: "Senda ticket" },
      { property: "og:description", content: "A bearer face. Whoever was handed the claim holds the value. This link is only the face." },
      { property: "og:image", content: "/og.jpg" },
    ],
  }),
});

function FacePage() {
  const { code } = Route.useParams();
  const clean = decodeURIComponent(code);
  const publicId = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean);
  const [usd, setUsd] = useState<number | null>(null);
  const [holds, setHolds] = useState("");

  useEffect(() => {
    if (!publicId) return;
    let live = true;
    void bearBag(clean)
      .then((bag) => {
        if (!live) return;
        setUsd(bag.find((row) => row.symbol === "USDC")?.ui ?? 0);
        setHolds(bag.map((row) => `${row.ui} ${row.symbol}`).join(" · "));
      })
      .catch(() => {
        if (live) setUsd(null);
      });
    return () => {
      live = false;
    };
  }, [clean, publicId]);

  return (
    <AppShell>
      <main className="min-h-dvh bg-[#101210] px-4 py-6 text-[#e7e2d6]">
        <div className="mx-auto max-w-md">
          {!publicId ? (
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">Ticket face</p>
              <h1 className="mt-2 text-3xl font-semibold text-white">That is not a public code</h1>
              <p className="mt-2 text-sm leading-relaxed text-white/55">This page only shows a ticket address. Do not paste a secret or a claim link here.</p>
            </div>
          ) : (
            <>
              <TicketFaceCard face={{ kind: "ticket", piece: "single", usd: usd ?? 0, code: clean, memo: holds || (usd == null ? "Reading the address…" : usd > 0 ? "" : "Empty. Nothing to claim yet.") }} />
              <p className="mt-3 text-xs leading-relaxed text-white/40">Read from the address itself. This page cannot spend it. The claim is the other link, the one with the key.</p>
            </>
          )}
          <Link to="/private" className="mt-4 inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Tickets</Link>
        </div>
      </main>
    </AppShell>
  );
}
