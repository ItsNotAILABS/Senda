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

const SOL: { id: WalletId; name: string; pick: (w: Window) => SolProvider | undefined }[] = [
  { id: "phantom", name: "Phantom", pick: (w) => (w as Win).phantom?.solana },
  { id: "solflare", name: "Solflare", pick: (w) => (w as Win).solflare },
  { id: "backpack", name: "Backpack", pick: (w) => (w as Win).backpack },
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

type Win = Window & {
  phantom?: { solana?: SolProvider };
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
}

export function leadName(): string {
  return SOL.find((row) => row.id === leadWallet())?.name || "Phantom";
}

export function leadMobile(): "phantom" | "solflare" | "backpack" | "okx" | "trust" | "coinbase-sol" | null {
  const id = leadWallet();
  if (id === "phantom" || id === "solflare" || id === "backpack" || id === "okx" || id === "trust" || id === "coinbase-sol") return id;
  return null;
}

export function chooseAccount(address: string) {
  try {
    sessionStorage.setItem(CHOSEN, address);
  } catch {
    /* private mode */
  }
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

/** The wallet the person connected, or the lead. Other installed wallets are not opened. */
export function activeSolProvider(): SolProvider | null {
  if (typeof window === "undefined") return null;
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
    throw new Error(
      inApp
        ? "This page is already inside the wallet. Tap Connect again."
        : `${choice?.name ?? "That wallet"} is not in this browser. On a phone, Phantom, Solflare, Backpack, OKX, Trust, or Coinbase opens this page inside the app.`,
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
