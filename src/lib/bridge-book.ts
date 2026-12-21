/** Live bridge, chain, and protocol catalogs. A name that did not answer is not invented. */

import { createServerFn } from "@tanstack/react-start";

export type CatalogBridge = { name: string; key: string; signs: boolean; logo: string };
export type CatalogChain = { name: string; key: string; id: number; signs: boolean; logo: string };
export type CatalogProtocol = { name: string; from: string; logo: string };
export type BridgeCatalog = {
  bridges: CatalogBridge[];
  chains: CatalogChain[];
  protocols: CatalogProtocol[];
  missed: string[];
};

const SIGN_DESK = ["debridge", "relay", "li.fi", "lifi", "mayan", "cctp", "across"];
const SIGN_CHAINS = new Set(["solana", "ethereum", "base", "arbitrum", "polygon", "optimism", "avalanche", "bsc", "monad", "hyperevm", "hyperliquid", "robinhood"]);

const ALIAS: Record<string, string> = {
  arbitrumone: "arbitrum",
  avalanchecchain: "avalanche",
  binancesmartchain: "bsc",
  bnb: "bsc",
  bnbsmartchain: "bsc",
  bnbchain: "bsc",
  binance: "bsc",
  ethereummainnet: "ethereum",
  monadmainnet: "monad",
  opmainnet: "optimism",
  op: "optimism",
  solanachain: "solana",
  polygonpos: "polygon",
  matic: "polygon",
  zksyncera: "zksync",
};

const OO = ["eth", "bsc", "polygon", "avax", "arbitrum", "base", "optimism", "fantom", "linea", "scroll", "zksync", "mantle", "cronos"] as const;

const VENUES: CatalogBridge[] = [
  { name: "deBridge", key: "debridge", signs: true, logo: "" },
  { name: "Relay", key: "relay", signs: true, logo: "" },
  { name: "LI.FI", key: "lifi", signs: true, logo: "" },
  { name: "Mayan", key: "mayan", signs: true, logo: "" },
  { name: "Across", key: "across", signs: true, logo: "" },
  { name: "Axelar", key: "axelar", signs: false, logo: "" },
];

let cached: { at: number; book: BridgeCatalog } | null = null;

function signsName(name: string): boolean {
  const n = name.toLowerCase();
  return SIGN_DESK.some((key) => n.includes(key));
}

function chainKey(name: string): string {
  let n = name.trim().toLowerCase();
  if (!n || /testnet|sepolia|devnet|goerli|holesky/.test(n)) return "";
  n = n.replace(/\s+mainnet$/, "").replace(/\s+chain$/, "");
  const compact = n.replace(/[^a-z0-9]+/g, "");
  return ALIAS[compact] || compact;
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Senda" }, signal: AbortSignal.timeout(14_000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

async function grab(label: string, url: string, missed: string[]): Promise<unknown | null> {
  try {
    return await getJson(url);
  } catch {
    missed.push(label);
    return null;
  }
}

async function readCatalog(): Promise<BridgeCatalog> {
  if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.book;
  const missed: string[] = [];
  const [tools, lifiChains, relay, debridge, mayan, across, axelar] = await Promise.all([
    grab("LI.FI tools", "https://li.quest/v1/tools", missed),
    grab("LI.FI chains", "https://li.quest/v1/chains", missed),
    grab("Relay", "https://api.relay.link/chains", missed),
    grab("deBridge", "https://dln.debridge.finance/v1.0/supported-chains-info", missed),
    grab("Mayan", "https://price-api.mayan.finance/v3/chains", missed),
    grab("Across", "https://app.across.to/api/swap/chains", missed),
    grab("Axelar", "https://api.axelarscan.io/api/getChains", missed),
  ]);

  const bridges: CatalogBridge[] = [];
  const seenBridge = new Set<string>();
  const addBridge = (name: string, key: string, signs: boolean, logo = "") => {
    const clean = name.trim();
    const id = clean.toLowerCase();
    if (!clean) return;
    if (seenBridge.has(id)) {
      const prev = bridges.find((row) => row.name.toLowerCase() === id);
      if (prev && !prev.logo && logo) prev.logo = logo;
      return;
    }
    seenBridge.add(id);
    bridges.push({ name: clean, key, signs: signs || signsName(clean), logo });
  };
  for (const row of VENUES) addBridge(row.name, row.key, row.signs, row.logo);
  const toolBody = tools as { bridges?: { name?: string; key?: string; logoURI?: string }[]; exchanges?: { name?: string; key?: string; logoURI?: string }[] } | null;
  for (const row of toolBody?.bridges || []) addBridge(row.name || "", row.key || row.name || "", false, row.logoURI || "");

  const chains = new Map<string, CatalogChain>();
  const addChain = (name: unknown, id: unknown, key?: unknown, logo?: unknown) => {
    if (typeof name !== "string") return;
    const slot = chainKey(name);
    if (!slot) return;
    const num = typeof id === "number" ? id : Number(id);
    const chainId = Number.isFinite(num) && num > 0 && num < 1e15 ? num : 0;
    const mark = typeof logo === "string" ? logo : "";
    const prev = chains.get(slot);
    const signs = SIGN_CHAINS.has(slot);
    if (!prev) chains.set(slot, { name: name.trim(), key: typeof key === "string" && key ? key : slot, id: chainId, signs, logo: mark });
    else {
      if (!prev.id && chainId) prev.id = chainId;
      if (!prev.logo && mark) prev.logo = mark;
    }
  };
  for (const row of (lifiChains as { chains?: { id?: number; key?: string; name?: string; logoURI?: string }[] } | null)?.chains || []) addChain(row.name, row.id, row.key, row.logoURI);
  for (const row of (relay as { chains?: { id?: number; name?: string; displayName?: string; disabled?: boolean; logoUrl?: string; iconUrl?: string }[] } | null)?.chains || []) {
    if (row.disabled) continue;
    addChain(row.displayName || row.name, row.id, row.name, row.logoUrl || row.iconUrl);
  }
  for (const row of (debridge as { chains?: { chainName?: string; originalChainId?: number; chainId?: number }[] } | null)?.chains || []) {
    addChain(row.chainName, row.originalChainId || row.chainId);
  }
  for (const row of (Array.isArray(mayan) ? mayan : []) as { fullChainName?: string; chainName?: string; chainId?: number; nameId?: string }[]) {
    addChain(row.fullChainName || row.chainName, row.chainId, row.nameId);
  }
  for (const row of (Array.isArray(across) ? across : []) as { name?: string; chainId?: number }[]) addChain(row.name, row.chainId);
  for (const row of (Array.isArray(axelar) ? axelar : []) as { chain_name?: string; name?: string; chain_id?: number | string; id?: string }[]) {
    addChain(row.chain_name || row.name, row.chain_id, row.id);
  }

  const protocols: CatalogProtocol[] = [];
  const seenProto = new Set<string>();
  const addProto = (name: string | undefined, from: string, logo = "") => {
    const clean = name?.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seenProto.has(key)) return;
    seenProto.add(key);
    protocols.push({ name: clean, from, logo });
  };
  for (const row of toolBody?.exchanges || []) addProto(row.name, "LI.FI", row.logoURI || "");
  for (const row of toolBody?.bridges || []) addProto(row.name, "LI.FI", row.logoURI || "");
  const dexes = await Promise.all(
    OO.map(async (chain) => {
      try {
        return (await getJson(`https://open-api.openocean.finance/v4/${chain}/dexList`)) as { data?: { name?: string }[] };
      } catch {
        return null;
      }
    }),
  );
  if (!dexes.some(Boolean)) missed.push("OpenOcean");
  for (const body of dexes) for (const row of body?.data || []) addProto(row.name, "OpenOcean");
  try {
    const labels = (await getJson("https://lite-api.jup.ag/swap/v1/program-id-to-label")) as Record<string, string>;
    for (const label of Object.values(labels)) addProto(label, "Jupiter");
  } catch {
    missed.push("Jupiter");
  }

  bridges.sort((a, b) => Number(b.signs) - Number(a.signs) || a.name.localeCompare(b.name));
  const chainRows = [...chains.values()].sort((a, b) => Number(b.signs) - Number(a.signs) || a.name.localeCompare(b.name));
  protocols.sort((a, b) => a.name.localeCompare(b.name));
  const book = { bridges, chains: chainRows, protocols, missed };
  if (bridges.length > 8 && chainRows.length > 80 && protocols.length > 200) cached = { at: Date.now(), book };
  return book;
}

export const bridgeCatalog = createServerFn({ method: "GET" }).handler(async () => readCatalog());
