/** Phone browsers have no wallet extension. Open the wallet's own browser. Sign there. */

import bs58 from "bs58";
import nacl from "tweetnacl";
import { phantomWalletBrowse, walletPage, WALLET_BROWSE_UNAVAILABLE } from "./wallet-browse";

export type MobileWallet = "phantom" | "solflare" | "backpack" | "okx" | "trust" | "coinbase-sol";

const SECRET = "senda.mobile.dapp.v1";
const SESSION = "senda.mobile.session.v1";
const PENDING = "senda.mobile.pending.v1";
const BACK = "senda.mobile.back.v1";
const HINT = "senda.mobile.hint.v1";

export type SignJob =
  | { kind: "broadcast"; note: string }
  | { kind: "perp"; action: "increase-position" | "decrease-position" };

type Session = {
  wallet: MobileWallet;
  publicKey: string;
  session: string;
  peerPublic: string;
};

type Pending = {
  wallet: MobileWallet;
  job: SignJob | null;
  txB64: string | null;
};

export function isPhoneBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)) return true;
  if (navigator.maxTouchPoints > 1) return true;
  if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) return true;
  return false;
}

/** True when this page is already the wallet's in-app browser. Do not open another link from here. */
export function insideWalletApp(): boolean {
  if (typeof window !== "undefined") {
    const w = window as unknown as {
      phantom?: { solana?: unknown };
      solana?: { isPhantom?: boolean; isSolflare?: boolean };
      solflare?: unknown;
      backpack?: unknown;
      okxwallet?: { solana?: unknown };
      trustwallet?: { solana?: unknown };
      coinbaseSolana?: unknown;
    };
    if (w.phantom?.solana || w.solana?.isPhantom || w.solana?.isSolflare || w.solflare || w.backpack || w.okxwallet?.solana || w.trustwallet?.solana || w.coinbaseSolana) return true;
  }
  if (typeof navigator === "undefined") return false;
  return /Phantom|Solflare|Backpack|OKX|Trust/i.test(navigator.userAgent);
}

/** True when a Solana wallet has injected a signer into this page. */
export function injectedWallet(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    phantom?: { solana?: { connect?: unknown } };
    solana?: { connect?: unknown };
    solflare?: { connect?: unknown };
    backpack?: { connect?: unknown };
    okxwallet?: { solana?: { connect?: unknown } };
    trustwallet?: { solana?: { connect?: unknown } };
    coinbaseSolana?: { connect?: unknown };
  };
  return Boolean(
    w.phantom?.solana?.connect ||
      w.solflare?.connect ||
      w.backpack?.connect ||
      w.okxwallet?.solana?.connect ||
      w.trustwallet?.solana?.connect ||
      w.coinbaseSolana?.connect ||
      w.solana?.connect,
  );
}

/** Opens this page inside the wallet app. Returns false when a signer is already here. */
export function openInWallet(wallet: MobileWallet): boolean {
  if (typeof window === "undefined") return false;
  if (insideWalletApp() || injectedWallet()) return false;
  return openWalletBrowser(wallet);
}

/** One-shot line left for the wallet browser: tap the trade again, this window can sign. */
export function takeBuyAgain(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const line = localStorage.getItem(HINT) || (typeof sessionStorage !== "undefined" ? sessionStorage.getItem(HINT) : "") || "";
    if (!line) return null;
    localStorage.removeItem(HINT);
    sessionStorage.removeItem(HINT);
    return line;
  } catch {
    return null;
  }
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function dappSecret(): Uint8Array {
  const saved = localStorage.getItem(SECRET);
  if (saved) return fromB64(saved);
  const pair = nacl.box.keyPair();
  localStorage.setItem(SECRET, b64(pair.secretKey));
  return pair.secretKey;
}

function dappPublic(): string {
  return bs58.encode(nacl.box.keyPair.fromSecretKey(dappSecret()).publicKey);
}

const PUBLIC_ORIGIN = "https://senda.pocketnova.app";

/** Builds a wallet browser handoff from the actual, approved browser origin. */
export function browseHref(wallet: MobileWallet, target?: string): string | null {
  if (typeof location === "undefined") return null;
  if (wallet === "phantom") return phantomWalletBrowse(location.href, target);
  const page = walletPage(location.href, target);
  if (!page) return null;
  const url = encodeURIComponent(page.href);
  const ref = encodeURIComponent(page.origin);
  if (wallet === "solflare") return `https://solflare.com/ul/v1/browse/${url}?ref=${ref}`;
  if (wallet === "backpack") return `https://backpack.app/ul/v1/browse/${url}?ref=${ref}`;
  if (wallet === "trust") return `https://link.trustwallet.com/open_url?coin_id=501&url=${url}`;
  if (wallet === "coinbase-sol") return `https://go.cb-w.com/dapp?cb_url=${url}`;
  return `okx://wallet/dapp/url?dappUrl=${url}`;
}

/** Phantom approves this app and sends the address back. That address is the account. */
export function phantomConnectUrl(): string | null {
  // Retained only for legacy production connections; previews use Browse, never this callback.
  if (typeof localStorage === "undefined" || typeof location === "undefined" || location.origin !== PUBLIC_ORIGIN) return null;
  const back = `${PUBLIC_ORIGIN}/wallets/app`;
  const params = new URLSearchParams({
    app_url: PUBLIC_ORIGIN,
    redirect_link: back,
    dapp_encryption_public_key: dappPublic(),
    cluster: "mainnet-beta",
  });
  return `https://phantom.com/ul/v1/connect?${params.toString()}`;
}

export function mobileSession(): Session | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const row = JSON.parse(localStorage.getItem(SESSION) || "null") as Session | null;
    if (!row?.publicKey || !row.session || !row.peerPublic) return null;
    return row;
  } catch {
    return null;
  }
}

function saveSession(row: Session) {
  localStorage.setItem(SESSION, JSON.stringify(row));
}

function sharedSecret(peerPublic: string): Uint8Array {
  return nacl.box.before(bs58.decode(peerPublic), dappSecret());
}

function decrypt(data: string, nonce: string, peerPublic: string): Record<string, string> {
  const opened = nacl.box.open.after(bs58.decode(data), bs58.decode(nonce), sharedSecret(peerPublic));
  if (!opened) throw new Error("The wallet reply could not be read. Connect again.");
  return JSON.parse(new TextDecoder().decode(opened)) as Record<string, string>;
}

function here(): string {
  return `${location.pathname}${location.search}`;
}

function rememberBack() {
  if (!location.pathname.startsWith("/wallets/app")) localStorage.setItem(BACK, here());
}

export function noteWalletReturn() {
  if (typeof localStorage === "undefined") return;
  rememberBack();
}

export function returnPath(): string {
  return localStorage.getItem(BACK) || "/wallets";
}

export function takeHint(): string {
  const hint = localStorage.getItem(HINT) || "";
  localStorage.removeItem(HINT);
  return hint;
}

function leave(url: string) {
  rememberBack();
  window.location.assign(url);
}

export function phantomBrowseHref(path?: string): string | null {
  return browseHref("phantom", path);
}

/** Opens the same approved preview/site. The buy signs there, never through a callback. */
export function openWalletBrowser(wallet: MobileWallet): boolean {
  if (typeof location === "undefined" || insideWalletApp() || location.pathname.startsWith("/wallets/app")) return false;
  const url = browseHref(wallet);
  if (!url) return false;
  leave(url);
  return true;
}

/** Signing happens on the wallet's injected provider, not in the phone browser. */
export function startMobileConnect(wallet: MobileWallet, _keepTx = false) {
  if (!openWalletBrowser(wallet)) throw new Error(WALLET_BROWSE_UNAVAILABLE);
  localStorage.removeItem(PENDING);
}

/** The phone browser cannot sign. Open the wallet on this same page and buy again there. */
export function startMobileSign(_bytes: Uint8Array, _job: SignJob) {
  if (insideWalletApp()) return;
  const wallet = mobileSession()?.wallet ?? readPending()?.wallet ?? "phantom";
  if (!browseHref(wallet)) throw new Error(WALLET_BROWSE_UNAVAILABLE);
  localStorage.setItem(PENDING, JSON.stringify({ wallet, job: null, txB64: null } satisfies Pending));
  localStorage.setItem(HINT, "Tap buy again. This window can see the wallet.");
  openWalletBrowser(wallet);
}

/** Backpack has no Phantom-style sign link. The page opens inside the app, where the buy button can see the wallet. */
export function openInsideBackpack() {
  startMobileConnect("backpack");
}

function readPending(): Pending | null {
  try {
    return JSON.parse(localStorage.getItem(PENDING) || "null") as Pending | null;
  } catch {
    return null;
  }
}

export type MobileReturn =
  | { type: "connect"; publicKey: string; label: string; resume: boolean }
  | { type: "signed"; bytes: Uint8Array; job: SignJob; label: string }
  | { type: "error"; message: string }
  | { type: "none" };

/** Wallet and KMS errors are not a Senda balance or a failed trade. Never print the raw text. */
export function walletErrorLine(raw: string): string {
  const text = raw || "";
  if (/oidc|kms|accountidentifier|organizationid|turnkey|token/i.test(text) || text.length > 180 || text.includes("{")) {
    return "Phantom is already open. Tap Connect Phantom. This page can sign once that wallet is connected. The earlier link was a login page, not the signer.";
  }
  if (/reject|cancel|denied/i.test(text)) return "The wallet closed the request. Tap Connect Phantom to try again.";
  return "The wallet did not finish connecting. Tap Connect Phantom. You stay in this app to approve.";
}

/** Read a signed reply if a wallet still sends one. A KMS error is not shown raw. */
export function takeMobileReturn(search: string): MobileReturn {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const error = q.get("errorMessage") || q.get("errorCode");
  if (error && !q.get("data")) {
    localStorage.removeItem(PENDING);
    return { type: "error", message: walletErrorLine(error) };
  }
  const data = q.get("data");
  const nonce = q.get("nonce");
  if (!data || !nonce) return { type: "none" };
  const peer = q.get("phantom_encryption_public_key") || q.get("solflare_encryption_public_key");
  const pending = readPending();
  const wallet = pending?.wallet ?? "phantom";
  const label = wallet === "solflare" ? "Solflare" : "Phantom";
  try {
    if (peer) {
      const body = decrypt(data, nonce, peer);
      if (!body.public_key || !body.session) throw new Error("The wallet did not return an address.");
      saveSession({ wallet, publicKey: body.public_key, session: body.session, peerPublic: peer });
      const resume = Boolean(pending?.txB64 && pending.job);
      return { type: "connect", publicKey: body.public_key, label, resume };
    }
    const session = mobileSession();
    if (!session || !pending?.job) throw new Error("The sign came back without a session. Connect again.");
    const body = decrypt(data, nonce, session.peerPublic);
    if (!body.transaction) throw new Error("The wallet did not return a signed transaction.");
    localStorage.removeItem(PENDING);
    return { type: "signed", bytes: bs58.decode(body.transaction), job: pending.job, label };
  } catch (e) {
    localStorage.removeItem(PENDING);
    return { type: "error", message: walletErrorLine(e instanceof Error ? e.message : "") };
  }
}

/** Old encrypted sign jobs are not resumed. Signing happens on the injected provider. */
export function resumeMobileSign() {
  localStorage.removeItem(PENDING);
}

/** Never show a wallet login payload as if Senda wrote it. */
export function humanWalletError(message: string): string {
  const raw = message.trim();
  if (/oidc|kms|accountidentifier|phantom\.com\/ul\/v1\/connect|\{/.test(raw.toLowerCase()) || raw.length > 180) {
    return insideWalletApp()
      ? "Phantom is already open. Tap Connect. This page signs here."
      : "That link was a wallet login page, not the signer. Open Phantom and buy on this page.";
  }
  if (/did not match the expected pattern/i.test(raw)) {
    return "The wallet could not read that transfer. Sign the same amount again.";
  }
  return raw || "The wallet did not connect.";
}
