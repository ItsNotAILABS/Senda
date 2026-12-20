/** One book for the tray. The phone and every agent, inside or outside, read the same cards. */

import { liveCards, poolCards, postedCard, type AgentCard } from "@/lib/agent-cards";
import { readHost, writeHost } from "@/lib/host-dir";

const FILE = "agent-tray.json";

type Book = { stars: string[]; posts: AgentCard[] };

async function readBook(): Promise<Book> {
  const raw = await readHost(FILE).catch(() => null);
  if (!raw) return { stars: [], posts: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<Book>;
    const stars = Array.isArray(parsed.stars) ? parsed.stars.filter((id) => typeof id === "string").slice(0, 200) : [];
    const posts = Array.isArray(parsed.posts) ? parsed.posts.filter((row) => row && typeof row.id === "string").slice(0, 24) : [];
    return { stars, posts };
  } catch {
    return { stars: [], posts: [] };
  }
}

async function writeBook(book: Book): Promise<void> {
  await writeHost(FILE, JSON.stringify({ stars: book.stars.slice(0, 200), posts: book.posts.slice(0, 24) }));
}

function paint(cards: AgentCard[], stars: string[]): AgentCard[] {
  const on = new Set(stars);
  return cards.map((card) => ({ ...card, starred: on.has(card.id) }));
}

export async function trayPayload(): Promise<{ signs: false; cards: AgentCard[]; line: string }> {
  const book = await readBook();
  let live: AgentCard[] = [];
  try {
    const { readAgentDesk } = await import("@/lib/agent-desk");
    const board = await readAgentDesk();
    live = liveCards(board.tape, new Set(book.stars));
  } catch {
    live = [];
  }
  const posts = paint(book.posts, book.stars);
  return {
    signs: false,
    cards: [...posts, ...live],
    line: "Light tray. A star sticks. A post is a card. Nothing here is signed.",
  };
}

export async function poolPayload(mint: string): Promise<{ signs: boolean; cards: AgentCard[]; line: string }> {
  const id = mint.trim();
  if (!id) return { signs: false, cards: [], line: "Pass the mint." };
  const book = await readBook();
  try {
    const { solanaService } = await import("@/lib/solana-services");
    const row = await solanaService("liquidity_pools", { mint: id });
    const flow = row.flow as { day?: { change?: number } } | undefined;
    const cards = poolCards(
      {
        mint: id,
        symbol: typeof row.symbol === "string" ? row.symbol : "",
        pools: Array.isArray(row.pools) ? (row.pools as { id?: string; dex?: string; type?: string; liquidity?: number; volume?: number; quote?: string }[]) : [],
        dayChange: Number(flow?.day?.change),
      },
      new Set(book.stars),
    );
    return {
      signs: cards.length > 0,
      cards,
      line: cards.length ? "Pool cards. A swap still needs your signature. These cards are not a transaction." : "No pool came back for that mint.",
    };
  } catch (error) {
    return { signs: false, cards: [], line: error instanceof Error ? error.message : "The pools did not answer." };
  }
}

export async function starPayload(id: string): Promise<{ signs: false; id: string; starred: boolean; line: string }> {
  const card = id.trim().slice(0, 120);
  if (!card) return { signs: false, id: "", starred: false, line: "Pass the card id." };
  const book = await readBook();
  const on = book.stars.includes(card);
  book.stars = on ? book.stars.filter((row) => row !== card) : [card, ...book.stars].slice(0, 200);
  await writeBook(book);
  return { signs: false, id: card, starred: !on, line: on ? "Star off." : "Star on." };
}

export async function postPayload(input: Record<string, unknown>): Promise<{ signs: false; cards: AgentCard[]; line: string }> {
  const book = await readBook();
  const made = postedCard(input, new Set(book.stars));
  if (!made.ok) return { signs: false, cards: [], line: made.line };
  book.posts = [made.card, ...book.posts].slice(0, 24);
  await writeBook(book);
  return { signs: false, cards: [made.card], line: "Posted on the light tray. It is a card. It did not sign." };
}

export async function agentCardCall(method: string, params: Record<string, unknown>) {
  if (method === "tray_cards") return trayPayload();
  if (method === "pool_cards") return poolPayload(typeof params.mint === "string" ? params.mint : "");
  if (method === "star_card") return starPayload(typeof params.id === "string" ? params.id : "");
  if (method === "post_card") return postPayload(params);
  return { signs: false, cards: [], line: "That card call does not exist." };
}
