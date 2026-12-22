import { useEffect, useState, type FormEvent } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { AgentWorkspace } from "@/components/agent-workspace";
import { BooksDesk } from "@/components/books-desk";
import { CardsDesk } from "@/components/cards-desk";
import { CoverDesk } from "@/components/cover-desk";
import { DocsDesk } from "@/components/docs-desk";
import { EquitiesDesk } from "@/components/equities-desk";
import { MakeDesk } from "@/components/make-desk";
import { PaymentsDesk, type SendPage } from "@/components/payments-desk";
import { PreDesk } from "@/components/pre-desk";
import { SolanaFloor } from "@/components/solana-floor";
import { VaultDesk } from "@/components/vault-desk";
import { WalletDesk } from "@/components/wallet-desk";
import { WalletsDesk } from "@/components/wallets-desk";
import { WorkDesk } from "@/components/work-desk";
import { getEquityBook, type EquityBook } from "@/lib/equities";
import { getPreRoutes, type PreRoute } from "@/lib/prestock";
import { useHouse } from "@/lib/use-house";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

const preRoute = getRouteApi("/pre");
const walletRoute = getRouteApi("/wallet");
const cardsRoute = getRouteApi("/cards");

export function PreView({ view }: { view: "book" | "ticket" | "cover" | "spend" | "stand" | "basket" | "hold" }) {
  const { q } = preRoute.useSearch();
  const names = useHouse();
  const [routes, setRoutes] = useState<PreRoute[]>([]);
  useEffect(() => {
    getPreRoutes()
      .then(setRoutes)
      .catch(() => undefined);
  }, []);
  return <PreDesk names={names} routes={routes} query={view === "book" ? (q ?? "") : ""} view={view} />;
}

type HarborGame = { id: string; title: string; line: string; href: string; price?: "free" | "once" | "sub"; usd?: number };

function priceLine(game: HarborGame): string {
  if (game.price === "once" && (game.usd || 0) > 0) return `$${game.usd} once`;
  if (game.price === "sub" && (game.usd || 0) > 0) return `$${game.usd} a month`;
  return "Free";
}

export function PlayLobby() {
  const [games, setGames] = useState<HarborGame[]>([]);
  const [title, setTitle] = useState("");
  const [line, setLine] = useState("");
  const [href, setHref] = useState("");
  const [price, setPrice] = useState<"free" | "once" | "sub">("free");
  const [usd, setUsd] = useState("5");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void fetch("/api/harbor")
      .then((res) => res.json() as Promise<{ games?: HarborGame[] }>)
      .then((body) => {
        if (live && Array.isArray(body.games)) setGames(body.games);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/harbor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, line, href, price, usd: price === "free" ? 0 : Number(usd) }),
      });
      const body = (await res.json()) as { game?: HarborGame; error?: string };
      if (!res.ok || !body.game) throw new Error(body.error || "The game was not added.");
      setGames((rows) => [body.game as HarborGame, ...rows.filter((row) => row.href !== body.game?.href)]);
      setTitle("");
      setLine("");
      setHref("");
      setPrice("free");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The game was not added.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 px-3 py-3 lg:px-4">
      <section>
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Harbor</p>
        <h1 className="mt-1 text-3xl tracking-tight">Games</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">Put a game here. Free, a one-time price, or a monthly price. An agent uses the same door. The link has to be https. Senda does not run the game and does not collect the price.</p>
      </section>
      <form onSubmit={(event) => void add(event)} className="grid gap-2">
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Name" className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-4 text-sm outline-none" />
        <input value={line} onChange={(event) => setLine(event.target.value)} placeholder="One line. What it is." className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-4 text-sm outline-none" />
        <input value={href} onChange={(event) => setHref(event.target.value)} placeholder="https://" inputMode="url" className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-4 font-mono text-sm outline-none" />
        <div className="flex gap-2">
          {(["free", "once", "sub"] as const).map((kind) => (
            <button key={kind} type="button" onClick={() => setPrice(kind)} className={`h-10 flex-1 rounded-full text-sm font-semibold ${price === kind ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>
              {kind === "free" ? "Free" : kind === "once" ? "Once" : "Monthly"}
            </button>
          ))}
        </div>
        {price === "free" ? null : <input value={usd} onChange={(event) => setUsd(event.target.value)} inputMode="decimal" placeholder="Price in dollars" className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-4 text-sm outline-none" />}
        <button type="submit" disabled={busy} className="h-12 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">{busy ? "Adding" : "Add the game"}</button>
      </form>
      {games.length === 0 ? <p className="text-sm text-white/40">None yet. Add one, or have an agent call post_game.</p> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {games.map((game) => (
          <a key={game.id} href={game.href} target="_blank" rel="noreferrer" className="rounded-2xl border border-white/10 bg-[#10131c] p-5">
            <p className="text-xl tracking-tight">{game.title}</p>
            <p className="mt-1 font-mono text-sm text-accent">{priceLine(game)}</p>
            <p className="mt-2 text-sm text-muted">{game.line}</p>
          </a>
        ))}
      </div>
    </div>
  );
}

export function PlayGame() {
  return (
    <div className="px-4 py-8">
      <p className="text-sm text-white/55">That game is not on this desk.</p>
      <Link to="/social" className="mt-3 inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Games</Link>
    </div>
  );
}

export function SendView({ page }: { page: SendPage }) {
  return <PaymentsDesk page={page} />;
}

export function ShopView({ view }: { view: "account" | "pay" | "chain" | "number" | "expenses" | "rails" }) {
  const { spend } = cardsRoute.useSearch();
  return <CardsDesk initialSpend={view === "pay" ? (spend ?? 0) : 0} view={view} />;
}

export function CoverView({ view }: { view: "drop" | "life" | "open" }) {
  const names = useHouse();
  return <CoverDesk names={names} view={view} />;
}

export function WorkView({ view }: { view: "jobs" | "sheet" | "page" }) {
  const names = useHouse();
  return <WorkDesk names={names} view={view} />;
}

export function ListedView({ view }: { view: "market" | "borrow" }) {
  const [book, setBook] = useState<EquityBook | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    let n = 0;
    const pull = () => {
      n += 1;
      getEquityBook()
        .then((next) => {
          if (live) setBook(next);
        })
        .catch((e: unknown) => {
          if (live) setError(e instanceof Error ? e.message : "The xStock book did not come back.");
        });
      if (n >= 6) window.clearInterval(id);
    };
    pull();
    const id = window.setInterval(pull, 8_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);
  if (!book && !error) return <p className="px-4 py-8 text-sm text-white/50">Reading the xStock book.</p>;
  if (!book) return <p className="px-4 py-8 text-sm text-down">{error}</p>;
  const priced = book.stocks.filter((row) => (row.price || 0) > 0).length;
  return (
    <EquitiesDesk
      book={book}
      view={view}
      note={`${book.stocks.length} xStocks from the issuer. ${priced} have a Jupiter price on this pass. A dash is still a listed name.`}
    />
  );
}

export function PortfolioView({ view }: { view: "holdings" | "sleeve" | "all" }) {
  const names = useHouse();
  return <VaultDesk names={names} view={view === "sleeve" ? "sleeve" : "holdings"} />;
}

export function ConvertView({ view }: { view: "swap" | "sell" | "card" }) {
  const { buy } = walletRoute.useSearch();
  return <WalletDesk buy={view === "swap" ? buy : undefined} view={view} />;
}

export function WalletsView({ view }: { view: "connect" | "power" }) {
  return <WalletsDesk view={view} />;
}

export function SolanaView({ view }: { view: "mints" | "index" | "signer" }) {
  const house = useHouse().filter((h) => h.venue === "prestocks");
  return <SolanaFloor house={house} view={view} />;
}

export function MakeView({ view }: { view: "board" | "post" }) {
  return <MakeDesk view={view} />;
}

export function BooksView({ view }: { view: "journal" | "tokens" }) {
  return <BooksDesk view={view} />;
}

export function DocsView({ book }: { book?: string }) {
  return <DocsDesk bookId={book} />;
}

export function AgentsView({ pane }: { pane: "studio" | "build" }) {
  const names = useHouse();
  return <AgentWorkspace names={names} pane={pane} />;
}
