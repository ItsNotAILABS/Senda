/** A locked copy of codes this phone made. The PIN never leaves the phone. Senda does not keep it. */

const PIN = "senda.vault.pin.v1";
const BOX = "senda.vault.box.v1";
const WAIT = "senda.vault.wait.v1";

type PinFile = { salt: string; check: string };
type Box = { sealed: string; at: number };

let openPin = "";

function store(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function b64(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function raw(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function pinFile(): PinFile | null {
  const saved = store()?.getItem(PIN);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved) as PinFile;
    if (!parsed.salt || !parsed.check) return null;
    return parsed;
  } catch {
    return null;
  }
}

function boxes(): Box[] {
  try {
    const parsed = JSON.parse(store()?.getItem(BOX) || "[]") as Box[];
    return Array.isArray(parsed) ? parsed.filter((row) => row && typeof row.sealed === "string") : [];
  } catch {
    return [];
  }
}

function waiting(): string[] {
  try {
    const parsed = JSON.parse(store()?.getItem(WAIT) || "[]") as string[];
    return Array.isArray(parsed) ? parsed.filter((row) => typeof row === "string" && row.length > 20) : [];
  } catch {
    return [];
  }
}

async function stretch(pin: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-512" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function seal(pin: string, salt: Uint8Array, text: string): Promise<string> {
  const key = await stretch(pin, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)));
  const packed = new Uint8Array(iv.length + cipher.length);
  packed.set(iv, 0);
  packed.set(cipher, iv.length);
  return b64(packed);
}

async function unseal(pin: string, salt: Uint8Array, packed: string): Promise<string> {
  const bytes = raw(packed);
  const key = await stretch(pin, salt);
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return new TextDecoder().decode(clear);
}

export function vaultArmed(): boolean {
  return Boolean(pinFile());
}

export function vaultOpen(): boolean {
  return openPin.length === 4 && vaultArmed();
}

export function vaultCount(): number {
  return boxes().length + waiting().length;
}

/** Four digits. Refuses an empty list. Seals the codes that already exist. */
export async function armVault(pin: string, tokens: string[]): Promise<void> {
  const disk = store();
  if (!disk) throw new Error("This phone cannot keep a vault.");
  if (vaultArmed()) throw new Error("The vault already has a lock.");
  const list = tokens.filter((token) => token.length > 20);
  if (!list.length) throw new Error("Make a code first.");
  if (!/^\d{4}$/.test(pin)) throw new Error("Use a 4-digit lock.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const check = await seal(pin, salt, "senda-vault");
  const next: Box[] = [];
  for (const token of list) next.push({ sealed: await seal(pin, salt, token), at: Date.now() });
  disk.setItem(PIN, JSON.stringify({ salt: b64(salt), check }));
  disk.setItem(BOX, JSON.stringify(next));
  disk.removeItem(WAIT);
  openPin = pin;
}

export async function unlockVault(pin: string): Promise<boolean> {
  const file = pinFile();
  if (!file || !/^\d{4}$/.test(pin)) return false;
  try {
    const salt = raw(file.salt);
    const word = await unseal(pin, salt, file.check);
    if (word !== "senda-vault") return false;
    openPin = pin;
    const held = waiting();
    if (held.length) {
      const next = boxes();
      for (const token of held) next.unshift({ sealed: await seal(pin, salt, token), at: Date.now() });
      store()?.setItem(BOX, JSON.stringify(next.slice(0, 40)));
      store()?.removeItem(WAIT);
    }
    return true;
  } catch {
    openPin = "";
    return false;
  }
}

export function shutVault() {
  openPin = "";
}

/** After the lock exists, a new code waits here until the vault is open, then it is sealed. */
export async function fileCode(token: string): Promise<void> {
  if (!token || token.length < 21 || !vaultArmed()) return;
  const file = pinFile();
  if (!file) return;
  if (!openPin) {
    const next = waiting().filter((row) => row !== token);
    next.unshift(token);
    store()?.setItem(WAIT, JSON.stringify(next.slice(0, 40)));
    return;
  }
  const salt = raw(file.salt);
  const next = boxes();
  next.unshift({ sealed: await seal(openPin, salt, token), at: Date.now() });
  store()?.setItem(BOX, JSON.stringify(next.slice(0, 40)));
}

export async function vaultCodes(): Promise<string[]> {
  const file = pinFile();
  if (!file || !openPin) return [];
  const salt = raw(file.salt);
  const out: string[] = [];
  for (const box of boxes()) {
    try {
      out.push(await unseal(openPin, salt, box.sealed));
    } catch {
      /* a bad box stays shut */
    }
  }
  return out;
}
