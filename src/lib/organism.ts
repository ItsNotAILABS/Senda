/** What Senda is, to itself. Pages, the tokens it moves, the contracts it calls, and what it keeps. An agent reads this. It does not invent a page. */

export type Organ = {
  id: string;
  title: string;
  path: string;
  search?: Record<string, string>;
  line: string;
  keys: string;
  tokens: string[];
  contracts: string[];
};

export type Keep = {
  id: string;
  where: "cookie" | "session" | "device";
  name: string;
  who: "user" | "desk";
  line: string;
};

export const PAGES: Organ[] = [
  { id: "home", title: "Home", path: "/", line: "The desk you land on.", keys: "home desk", tokens: ["SOL", "USDC"], contracts: [] },
  { id: "trade", title: "Trade", path: "/invest", line: "The book. Spot, names, perps, and the queue.", keys: "trade invest spot book buy sell", tokens: ["SOL", "USDC", "USDT"], contracts: ["jupiter", "dflow"] },
  { id: "markets", title: "Markets", path: "/wire", line: "The tape and the wire.", keys: "markets news wire tape headlines", tokens: [], contracts: [] },
  { id: "swap", title: "Swap", path: "/wallet", line: "Convert one token for another. The wallet signs.", keys: "swap convert wallet usdc", tokens: ["USDC", "USDT", "SOL"], contracts: ["token", "jupiter", "cctp-msg"] },
  { id: "send", title: "Send", path: "/payments", line: "Pay an address or a handle in USDC.", keys: "send pay usdc transfer", tokens: ["USDC", "USDT"], contracts: ["token", "ata", "memo"] },
  { id: "portfolio", title: "Portfolio", path: "/vault", line: "What this login holds.", keys: "portfolio vault balances positions", tokens: ["USDC", "SOL"], contracts: ["kamino", "aave-eth"] },
  { id: "ledger", title: "Ledger", path: "/ledger", line: "Receipts. Each one links to Solscan.", keys: "ledger receipts solscan history", tokens: ["USDC"], contracts: ["token"] },
  { id: "agents", title: "Agents", path: "/agents", line: "The agents that live on this desk.", keys: "agent agents ai worker", tokens: [], contracts: [] },
  { id: "studio", title: "Agent studio", path: "/agents/build", line: "Build a worker and give it tools.", keys: "studio build worker tools workspace", tokens: [], contracts: [] },
  { id: "cards", title: "Card", path: "/cards", line: "The card against USDC.", keys: "card pay rain visa", tokens: ["USDC"], contracts: [] },
  { id: "profile", title: "Profile", path: "/profile", line: "The login, the picture, and the signer.", keys: "profile account login picture", tokens: [], contracts: [] },
  { id: "contracts", title: "Contracts", path: "/contracts", line: "The programs this desk already calls.", keys: "contracts programs mints registry", tokens: ["USDC"], contracts: ["token", "usdc"] },
  { id: "work", title: "Work", path: "/work", line: "A job, a sheet, a page.", keys: "work job sheet", tokens: ["USDC"], contracts: ["token"] },
  { id: "world", title: "World", path: "/world", line: "A corridor off Solana.", keys: "world naira mexico send corridor", tokens: ["USDC"], contracts: [] },
  { id: "play", title: "Play", path: "/social", line: "The floor.", keys: "play social game", tokens: [], contracts: [] },
  { id: "loans", title: "Loans", path: "/vault/loans", line: "Supply or borrow. The pool holds the tokens, not Senda.", keys: "loans borrow kamino aave", tokens: ["USDC", "SOL"], contracts: ["kamino", "aave-eth", "aave-base"] },
  { id: "news", title: "News", path: "/news", line: "The wire, on its own page.", keys: "news headlines wire", tokens: [], contracts: [] },
  { id: "passport", title: "Passport", path: "/passport", line: "The account that follows the login.", keys: "passport identity account", tokens: [], contracts: [] },
];

export const KEEPS: Keep[] = [
  {
    id: "session",
    where: "cookie",
    name: "__Host-grok-auth.session_token",
    who: "user",
    line: "The login. HttpOnly. A write is scoped to this user. It is not forwarded to Jupiter, CoinGecko, or a Solana node.",
  },
  {
    id: "gate",
    where: "cookie",
    name: "__Host-grok_gate_session",
    who: "desk",
    line: "This browser passed the sign-in gate. It holds no key and no balance.",
  },
  {
    id: "door",
    where: "session",
    name: "senda.door.v11",
    who: "desk",
    line: "The intro already played on this tab. It is not a cookie.",
  },
  {
    id: "workers",
    where: "device",
    name: "senda.workspace.v2",
    who: "user",
    line: "The agents this phone made. The profile and the receipts live on the account, not in this key.",
  },
];

export const TOKENS = [
  { symbol: "USDC", chain: "Solana", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", line: "The dollar a payment, a swap, and a card fund move." },
  { symbol: "USDT", chain: "Solana", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", line: "The other dollar. The same token program signs it." },
  { symbol: "SOL", chain: "Solana", mint: "So11111111111111111111111111111111111111112", line: "Pays the signature and the rent. Not a dollar." },
  { symbol: "USDC", chain: "Ethereum", mint: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", line: "USDC after a CCTP mint. The wallet switches chain, then signs." },
  { symbol: "USDC", chain: "Base", mint: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", line: "USDC on Base. Same rule." },
] as const;

export function sense(pathname: string): Organ {
  const path = (pathname || "/").split("?")[0];
  const hits = PAGES.filter((page) => path === page.path || (page.path !== "/" && path.startsWith(page.path)));
  hits.sort((a, b) => b.path.length - a.path.length);
  return hits[0] || PAGES[0];
}

export function ask(text: string): Organ | null {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1);
  if (!words.length) return null;
  let best: Organ | null = null;
  let score = 0;
  for (const page of PAGES) {
    const hay = `${page.title} ${page.line} ${page.keys}`.toLowerCase();
    let n = 0;
    for (const word of words) if (hay.includes(word)) n += word.length > 3 ? 2 : 1;
    if (page.title.toLowerCase() === text.trim().toLowerCase()) n += 8;
    if (n > score) {
      score = n;
      best = page;
    }
  }
  return score > 0 ? best : null;
}

export function pageTokens(page: Organ) {
  return TOKENS.filter((row) => page.tokens.includes(row.symbol));
}

/** Where an agent's tools can take a person. The wallet still signs. */
export function agentDoor(tools: string[]): Organ {
  if (tools.includes("trade") || tools.includes("book")) return sense("/invest");
  if (tools.includes("wire")) return sense("/wire");
  if (tools.includes("chain")) return sense("/ledger");
  if (tools.includes("tape")) return sense("/wire");
  return sense("/agents/build");
}
