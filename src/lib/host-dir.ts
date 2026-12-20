/** A writable book on this host. A missing sandbox path is skipped. The caller never sees a raw filesystem error. */

export const HOST_BOOK_MISS = "This host has no book to store. Nothing was asked of the wallet.";

type Disk = {
  existsSync: (path: string) => boolean;
  mkdirSync: (path: string, opts?: { recursive?: boolean }) => void;
  readFileSync: (path: string, enc: "utf8") => string;
  writeFileSync: (path: string, body: string, opts?: { mode?: number }) => void;
};

let cached = "";

function join(...parts: string[]): string {
  return parts.filter(Boolean).join("/").replace(/\/{2,}/g, "/");
}

/** Node's filesystem, only on the server. The browser never loads node:fs. */
function disk(): Disk | null {
  if (typeof window !== "undefined") return null;
  try {
    const proc = process as typeof process & { getBuiltinModule?: (id: string) => Disk };
    const builtin = typeof proc.getBuiltinModule === "function" ? proc.getBuiltinModule("node:fs") : null;
    if (builtin && typeof builtin.mkdirSync === "function") return builtin;
  } catch {
    /* The require path below is the fallback. */
  }
  try {
    return Function("return require('node:fs')")() as Disk;
  } catch {
    return null;
  }
}

/** First directory this process can create. A candidate that cannot be created is skipped. */
export function pickWritable(candidates: string[]): string {
  const fs = disk();
  if (!fs) return "";
  for (const dir of candidates) {
    if (!dir || dir.includes("\0")) continue;
    try {
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    } catch {
      /* this host cannot create that directory */
    }
  }
  return "";
}

export function hostDataDir(): string {
  if (cached) return cached;
  const cwd = typeof process !== "undefined" ? process.cwd() : "";
  const fromEnv = typeof process !== "undefined" ? process.env.SENDA_DATA_DIR || "" : "";
  const found = pickWritable([fromEnv, cwd ? join(cwd, "data") : "", "/tmp/senda-data"]);
  if (found) cached = found;
  return found;
}

/** A file inside the host book. The name is a file name, not a path. */
export function hostBook(name: string): string {
  if (!/^[a-z0-9][a-z0-9.-]{0,80}$/i.test(name)) throw new Error(HOST_BOOK_MISS);
  const dir = hostDataDir();
  if (!dir) throw new Error(HOST_BOOK_MISS);
  return join(dir, name);
}

export function resetHostDirForTests(): void {
  cached = "";
}

/** Python package next to the app. A missing tree is null, not a thrown path. */
export function pyPackage(folder: string): string | null {
  if (!/^[a-z0-9_]+$/i.test(folder)) return null;
  const fs = disk();
  if (!fs) return null;
  const cwd = typeof process !== "undefined" ? process.cwd() : "";
  const roots = [cwd ? join(cwd, "py") : "", cwd ? join(cwd, "..", "py") : ""].filter(Boolean);
  return roots.find((dir) => fs.existsSync(join(dir, folder, "engine.py"))) ?? null;
}

/** Treasury note, if this host has one. Missing is an empty string, not an exception. */
export async function readTreasuryNote(): Promise<string> {
  if (typeof window !== "undefined") return "";
  const { readFile } = await import("node:fs/promises");
  const cwd = typeof process !== "undefined" ? process.cwd() : "";
  const paths = [
    typeof process !== "undefined" ? process.env.SENDA_KEYS_FILE || "" : "",
    cwd ? join(cwd, "artifacts/senda-treasury-keys.txt") : "",
  ].filter(Boolean);
  for (const path of paths) {
    try {
      return await readFile(path, "utf8");
    } catch {
      /* not on this host */
    }
  }
  return "";
}

/** A missing interpreter is a sentence, not the operating system's path error. */
export function engineError(error: unknown, line: string): Error {
  const msg = error instanceof Error ? error.message : "";
  if (/ENOENT|spawn |no such file|EACCES|EPERM|EROFS|ENOTDIR|EISDIR|mkdir /i.test(msg)) return new Error(line);
  return error instanceof Error ? error : new Error(line);
}

function missingFile(error: unknown): boolean {
  const code = error && typeof error === "object" && "code" in error ? String((error as { code?: unknown }).code || "") : "";
  return code === "ENOENT";
}

/** The book text, or null when that file has not been written. Any other filesystem failure is the host sentence. */
export async function readHost(name: string): Promise<string | null> {
  const path = hostBook(name);
  try {
    const { readFile } = await import("node:fs/promises");
    return await readFile(path, "utf8");
  } catch (error) {
    if (missingFile(error)) return null;
    throw new Error(HOST_BOOK_MISS);
  }
}

/** Writes the book. A failed write is the host sentence, never a path. */
export async function writeHost(name: string, body: string): Promise<void> {
  const path = hostBook(name);
  try {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(path, body, { mode: 0o600 });
  } catch {
    throw new Error(HOST_BOOK_MISS);
  }
}

export function readHostSync(name: string): string | null {
  const fs = disk();
  if (!fs) return null;
  const path = hostBook(name);
  try {
    return fs.readFileSync(path, "utf8");
  } catch (error) {
    if (missingFile(error)) return null;
    throw new Error(HOST_BOOK_MISS);
  }
}

export function writeHostSync(name: string, body: string): void {
  const fs = disk();
  if (!fs) throw new Error(HOST_BOOK_MISS);
  const path = hostBook(name);
  try {
    fs.writeFileSync(path, body, { mode: 0o600 });
  } catch {
    throw new Error(HOST_BOOK_MISS);
  }
}
