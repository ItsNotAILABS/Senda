import { insideWalletApp, isPhoneBrowser, openInsideBackpack, startMobileConnect } from "@/lib/mobile-wallet";

type SolProvider = {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toString: () => string };
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: { toString: () => string } }>;
  signAndSendTransaction?: (tx: unknown) => Promise<{ signature: string | Uint8Array }>;
  signTransaction?: (tx: unknown) => Promise<{ serialize: () => Uint8Array }>;
  on?: (event: string, cb: (key: { toString: () => string } | null) => void) => void;
  off?: (event: string, cb: (key: { toString: () => string } | null) => void) => void;
};

type EvmProvider = {
  request: (a: { method: string }) => Promise<unknown>;
  isMetaMask?: boolean;
  isRabby?: boolean;
  isCoinbaseWallet?: boolean;
  isBraveWallet?: boolean;
};

export type WalletId =
  | "phantom"
  | "solflare"
  | "backpack"
  | "glow"
  | "okx"
  | "bitget"
  | "trust"
  | "coinbase-sol"
  | "nightly"
  | "coin98"
  | "metamask"
  | "rabby"
  | "coinbase"
  | "brave";

export type WalletChoice = {
  id: WalletId;
  name: string;
  chain: "solana" | "evm";
  installed: boolean;
};

type Win = Window & {
  phantom?: { solana?: SolProvider };
  solana?: SolProvider;
  solflare?: SolProvider;
  backpack?: SolProvider;
  glowSolana?: SolProvider;
  okxwallet?: { solana?: SolProvider };
  bitkeep?: { solana?: SolProvider };
  trustwallet?: { solana?: SolProvider };
  coinbaseSolana?: SolProvider;
  nightly?: { solana?: SolProvider };
  coin98?: { sol?: SolProvider };
  ethereum?: EvmProvider & { providers?: EvmProvider[] };
};

function solanaGlobal(w: Window): SolProvider | undefined {
  return (w as Win).solana;
}

/** The wallet app whose browser this page is. A desktop with two extensions is not this. */
export function hostWallet(): WalletId | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/Solflare/i.test(ua)) return "solflare";
  if (/Phantom/i.test(ua)) return "phantom";
  if (/Backpack/i.test(ua)) return "backpack";
  if (/OKApp|OKX Wallet/i.test(ua)) return "okx";
  if (/TrustWallet|Trust\//i.test(ua)) return "trust";
  if (/CoinbaseWallet/i.test(ua)) return "coinbase-sol";
  return null;
}

function pickPhantom(w: Window): SolProvider | undefined {
  const direct = (w as Win).phantom?.solana;
  if (direct?.connect && !direct.isSolflare) return direct;
  const sol = solanaGlobal(w);
  if (sol?.connect && sol.isPhantom && !sol.isSolflare && hostWallet() !== "solflare") return sol;
  return undefined;
}

function pickSolflare(w: Window): SolProvider | undefined {
  const direct = (w as Win).solflare;
  if (direct?.connect) return direct;
  const sol = solanaGlobal(w);
  if (sol?.connect && (sol.isSolflare || hostWallet() === "solflare")) return sol;
  return undefined;
}

function pickBackpack(w: Window): SolProvider | undefined {
  const direct = (w as Win).backpack;
  if (direct?.connect) return direct;
  const sol = solanaGlobal(w);
  if (sol?.connect && (sol.isBackpack || hostWallet() === "backpack")) return sol;
  return undefined;
}

const SOL: { id: WalletId; name: string; pick: (w: Window) => SolProvider | undefined }[] = [
  { id: "phantom", name: "Phantom", pick: pickPhantom },
  { id: "solflare", name: "Solflare", pick: pickSolflare },
  { id: "backpack", name: "Backpack", pick: pickBackpack },
  { id: "glow", name: "Glow", pick: (w) => (w as Win).glowSolana },
  { id: "okx", name: "OKX", pick: (w) => (w as Win).okxwallet?.solana },
  { id: "bitget", name: "Bitget", pick: (w) => (w as Win).bitkeep?.solana },
  { id: "trust", name: "Trust", pick: (w) => (w as Win).trustwallet?.solana },
  { id: "coinbase-sol", name: "Coinbase", pick: (w) => (w as Win).coinbaseSolana },
  { id: "nightly", name: "Nightly", pick: (w) => (w as Win).nightly?.solana },
  { id: "coin98", name: "Coin98", pick: (w) => (w as Win).coin98?.sol },
];

const EVM: { id: WalletId; name: string; pick: (e: EvmProvider) => boolean }[] = [
  { id: "metamask", name: "MetaMask", pick: (e) => Boolean(e.isMetaMask && !e.isBraveWallet) },
  { id: "rabby", name: "Rabby", pick: (e) => Boolean(e.isRabby) },
  { id: "coinbase", name: "Coinbase Wallet", pick: (e) => Boolean(e.isCoinbaseWallet) },
  { id: "brave", name: "Brave Wallet", pick: (e) => Boolean(e.isBraveWallet) },
];

function ethereumProviders(): EvmProvider[] {
  if (typeof window === "undefined") return [];
  const eth = (window as Win).ethereum;
  if (!eth) return [];
  return eth.providers?.length ? eth.providers : [eth];
}

export function detectWallets(): WalletChoice[] {
  if (typeof window === "undefined") {
    return [...SOL.map((s) => ({ id: s.id, name: s.name, chain: "solana" as const, installed: false })), ...EVM.map((e) => ({ id: e.id, name: e.name, chain: "evm" as const, installed: false }))];
  }
  const sol = SOL.map((s) => ({
    id: s.id,
    name: s.name,
    chain: "solana" as const,
    installed: Boolean(s.pick(window)?.connect),
  }));
  const evms = ethereumProviders();
  const evm = EVM.map((e) => ({
    id: e.id,
    name: e.name,
    chain: "evm" as const,
    installed: evms.some((p) => e.pick(p)),
  }));
  return [...sol, ...evm];
}

const ACTIVE = "senda.activeWallet";
const CHOSEN = "senda.chosenAccount";
const LEAD = "senda.leadWallet";
const accountListeners = new Set<() => void>();

export function leadWallet(): WalletId {
  try {
    const id = localStorage.getItem(LEAD);
    if (id && SOL.some((row) => row.id === id)) return id as WalletId;
  } catch {
    /* private mode */
  }
  return "phantom";
}

/** Changes who is asked first. It does not connect that wallet, and it does not open the others. */
export function setLeadWallet(id: WalletId) {
  try {
    localStorage.setItem(LEAD, id);
  } catch {
    /* private mode */
  }
  accountListeners.forEach((fn) => fn());
}

export function leadName(): string {
  return SOL.find((row) => row.id === leadWallet())?.name || "Phantom";
}

/** The wallet app this page is inside, or Solflare when it is the only signer injected. */
export function injectedSeat(): { id: WalletId; name: string; address: string } | null {
  if (typeof window === "undefined") return null;
  const host = hostWallet();
  if (host) {
    const spec = SOL.find((row) => row.id === host);
    const provider = spec?.pick(window);
    return { id: host, name: spec?.name || "Wallet", address: provider?.publicKey?.toString() || "" };
  }
  const w = window as Win;
  if (!w.phantom?.solana?.connect && (w.solflare?.connect || w.solana?.isSolflare)) {
    const provider = pickSolflare(window);
    return { id: "solflare", name: "Solflare", address: provider?.publicKey?.toString() || "" };
  }
  return null;
}

/** Label for the signer that is actually on this page. Phantom only when Phantom is the one open. */
export function liveStamp(): { label: string; kind: "phantom" | "solana" } {
  const seat = injectedSeat();
  if (!seat || seat.id === "phantom") return { label: seat?.name || "Phantom", kind: "phantom" };
  return { label: seat.name, kind: "solana" };
}

let seatBooted = false;

/** One auto-connect per page load. A second mount must not ask the wallet again. */
export function claimAutoConnect(): boolean {
  if (seatBooted) return false;
  seatBooted = true;
  return true;
}

/** The wallet the dock should name. Inside Solflare that name is Solflare, even if Phantom was remembered. */
export function seatLabel(links: { kind: string; label: string; address: string }[]): { id: WalletId; name: string; address: string } {
  const sol = (Array.isArray(links) ? links : []).filter((row) => row && (row.kind === "phantom" || row.kind === "solana"));
  const seat = injectedSeat();
  if (seat) {
    const named = sol.find((row) => row.label === seat.name);
    return { id: seat.id, name: seat.name, address: seat.address || named?.address || "" };
  }
  const id = leadWallet();
  const name = SOL.find((row) => row.id === id)?.name || "Wallet";
  const named = sol.find((row) => row.label === name);
  if (named) {
    const resolved = SOL.find((row) => row.name === named.label)?.id || id;
    return { id: resolved, name: named.label, address: named.address };
  }
  if (id === "phantom") {
    const other = sol.find((row) => row.kind === "solana" && row.label && row.label !== "Phantom");
    const phantom = sol.find((row) => row.kind === "phantom");
    if (other && !phantom) {
      const resolved = SOL.find((row) => row.name === other.label)?.id || id;
      return { id: resolved, name: other.label, address: other.address };
    }
    if (phantom) return { id: "phantom", name: phantom.label || "Phantom", address: phantom.address };
  }
  return { id, name, address: "" };
}

export function leadMobile(): "phantom" | "solflare" | "backpack" | "okx" | "trust" | "coinbase-sol" | null {
  const id = leadWallet();
  if (id === "phantom" || id === "solflare" || id === "backpack" || id === "okx" || id === "trust" || id === "coinbase-sol") return id;
  return null;
}

export function watchAccount(fn: () => void) {
  accountListeners.add(fn);
  return () => {
    accountListeners.delete(fn);
  };
}

export function chooseAccount(address: string) {
  try {
    sessionStorage.setItem(CHOSEN, address);
  } catch {
    /* private mode */
  }
  accountListeners.forEach((fn) => fn());
}

export function chosenAccount(): string {
  try {
    return sessionStorage.getItem(CHOSEN) || "";
  } catch {
    return "";
  }
}

export type LiveSeat = { id: WalletId; name: string; address: string; chain: "solana" | "evm" };

/** The account each installed wallet is showing. A wallet does not list the accounts it has closed. */
export function liveSeats(): LiveSeat[] {
  if (typeof window === "undefined") return [];
  const out: LiveSeat[] = [];
  for (const row of SOL) {
    const provider = row.pick(window);
    const address = provider?.publicKey?.toString() || "";
    if (!address) continue;
    out.push({ id: row.id, name: row.name, address, chain: "solana" });
  }
  return out;
}

export function rememberWallet(id: WalletId) {
  try {
    sessionStorage.setItem(ACTIVE, id);
  } catch {
    /* private mode */
  }
}

/** The wallet the person connected, or the one whose browser this page is. Other installed wallets are not opened. */
export function activeSolProvider(): SolProvider | null {
  if (typeof window === "undefined") return null;
  const host = hostWallet() || injectedSeat()?.id || null;
  if (host) {
    const provider = SOL.find((row) => row.id === host)?.pick(window);
    if (provider?.connect) return provider;
  }
  let remembered = "";
  try {
    remembered = sessionStorage.getItem(ACTIVE) || "";
  } catch {
    remembered = "";
  }
  const ids = [remembered, leadWallet()];
  for (const id of ids) {
    const spec = SOL.find((row) => row.id === id);
    const provider = spec?.pick(window);
    if (provider?.connect && (provider.signAndSendTransaction || provider.signTransaction)) return provider;
  }
  return null;
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitChoice(id: WalletId, ms: number): Promise<WalletChoice | undefined> {
  const started = Date.now();
  const found = () => detectWallets().find((w) => w.id === id);
  if (found()?.installed) return found();
  while (Date.now() - started < ms) {
    const row = found();
    if (row?.installed) return row;
    await wait(120);
  }
  return found();
}

export async function connectWallet(id: WalletId): Promise<{ address: string; label: string; chain: "solana" | "evm" }> {
  const inApp = insideWalletApp();
  let choice = detectWallets().find((w) => w.id === id);
  const canOpen = id === "phantom" || id === "solflare" || id === "backpack" || id === "okx" || id === "trust" || id === "coinbase-sol";
  if (!choice?.installed && (inApp || (isPhoneBrowser() && canOpen))) {
    choice = await waitChoice(id, inApp ? 4000 : 600);
  }
  if (!choice?.installed && !inApp && isPhoneBrowser()) {
    const mobile = id === "phantom" || id === "solflare" || id === "backpack" || id === "okx" || id === "trust" || id === "coinbase-sol" ? id : null;
    if (mobile) {
      if (mobile === "backpack") openInsideBackpack();
      else startMobileConnect(mobile);
      return new Promise(() => {});
    }
  }
  if (!choice?.installed) {
    const named = SOL.find((row) => row.id === id)?.name || choice?.name || "That wallet";
    throw new Error(
      inApp
        ? `${named} is open, but this page cannot see it yet. Tap ${named} again.`
        : `${named} is not in this browser. On a phone, Phantom, Solflare, Backpack, OKX, Trust, or Coinbase opens this page inside the app.`,
    );
  }
  if (choice.chain === "solana") {
    const spec = SOL.find((s) => s.id === id);
    const provider = spec?.pick(window);
    if (!provider) throw new Error(`${choice.name} is not in this browser.`);
    const res = await provider.connect();
    const address = res?.publicKey?.toString() || provider.publicKey?.toString();
    if (!address) throw new Error(`${choice.name} returned no account.`);
    rememberWallet(id);
    chooseAccount(address);
    return { address, label: choice.name, chain: "solana" };
  }
  const spec = EVM.find((e) => e.id === id);
  const provider = ethereumProviders().find((p) => spec?.pick(p));
  if (!provider) throw new Error(`${choice.name} is not in this browser.`);
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  const address = accounts?.[0];
  if (!address) throw new Error(`${choice.name} returned no account.`);
  return { address, label: choice.name, chain: "evm" };
}

/** Point the next signature at the wallet that is already showing this address. */
export function armAccount(address: string): { signs: boolean; open: string; wallet: string } {
  const seats = liveSeats();
  const hit = seats.find((row) => row.address === address);
  if (hit) {
    rememberWallet(hit.id);
    chooseAccount(address);
    return { signs: true, open: address, wallet: hit.name };
  }
  chooseAccount(address);
  const open = activeSolProvider()?.publicKey?.toString() || "";
  const wallet = seats.find((row) => row.address === open)?.name || leadName();
  return { signs: Boolean(open) && open === address, open, wallet };
}

/** Refuse a signature when the open wallet is a different account. A phone with no wallet injected is left alone. */
export function assertCanSign(address: string): void {
  const armed = armAccount(address);
  if (armed.signs || !armed.open) return;
  const want = `${address.slice(0, 4)}…${address.slice(-4)}`;
  const have = `${armed.open.slice(0, 4)}…${armed.open.slice(-4)}`;
  throw new Error(`This trade is for ${want}. ${armed.wallet} is open on ${have}. Switch to ${want} in that wallet, then sign. Nothing was sent.`);
}

export function signingAddress(): string {
  return activeSolProvider()?.publicKey?.toString() || "";
}
