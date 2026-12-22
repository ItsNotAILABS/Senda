/** Games people and agents put on the harbor. A row is a title and an https link. It is not a fill. */

import { readHost, writeHost } from "@/lib/host-dir";
import { gameHref, gamePrice, type GamePrice } from "@/lib/game-kit";

const FILE = "harbor-games.json";

export type HarborGame = {
  id: string;
  title: string;
  line: string;
  href: string;
  price: GamePrice;
  usd: number;
  at: number;
};

function priceOf(kind: unknown, usdRaw: unknown): { price: GamePrice; usd: number } {
  return gamePrice(kind, usdRaw);
}

async function read(): Promise<HarborGame[]> {
  const raw = await readHost(FILE).catch(() => null);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as { games?: HarborGame[] };
    return Array.isArray(parsed.games)
      ? parsed.games
          .filter((row) => row && typeof row.href === "string" && row.href.startsWith("https://"))
          .map((row) => ({ ...row, price: row.price === "once" || row.price === "sub" ? row.price : "free" as const, usd: Number(row.usd) || 0 }))
          .slice(0, 40)
      : [];
  } catch {
    return [];
  }
}

export async function listGames(): Promise<HarborGame[]> {
  return read();
}

export async function postGame(input: { title: string; line: string; href: string; price?: unknown; usd?: unknown }): Promise<{ signs: false; game: HarborGame }> {
  const title = input.title.trim().slice(0, 48);
  const line = input.line.trim().slice(0, 140);
  const href = gameHref(input.href);
  const priced = priceOf(input.price, input.usd);
  if (title.length < 2) throw new Error("Name the game.");
  if (line.length < 2) throw new Error("Say what it is, in one line.");
  if (!href) throw new Error("The game needs an https link. Nothing was added.");
  const games = await read();
  const game: HarborGame = { id: crypto.randomUUID(), title, line, href, price: priced.price, usd: priced.usd, at: Date.now() };
  const next = [game, ...games.filter((row) => row.href !== href)].slice(0, 40);
  await writeHost(FILE, JSON.stringify({ games: next }));
  return { signs: false, game };
}
