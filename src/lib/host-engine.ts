/** One way to run a host engine. Go fetches. Python decides. The caller keeps the old path. */

import { engineError, pyPackage } from "@/lib/host-dir";

const bins = new Map<string, string>();

type Child = {
  stdout: { on: (ev: string, cb: (chunk: Buffer) => void) => void };
  stderr: { on: (ev: string, cb: (chunk: Buffer) => void) => void };
  stdin: { end: (body: string) => void };
  on: (ev: string, cb: (code: unknown) => void) => void;
  kill: () => void;
};

function nodeSpawn(cmd: string, args: string[], cwd?: string): Child {
  type SpawnModule = { spawn: (c: string, a: string[], o: object) => Child };
  const proc = process as typeof process & { getBuiltinModule?: (id: string) => SpawnModule };
  const mod = proc.getBuiltinModule?.("node:child_process") ??
    (Function("return require")() as (id: string) => SpawnModule)("node:child_process");
  return mod.spawn(cmd, args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
}

function nodeExists(path: string): boolean {
  if (typeof window !== "undefined") return false;
  try {
    const req = Function("return require")() as (id: string) => { existsSync: (p: string) => boolean };
    return req("node:fs").existsSync(path);
  } catch {
    return false;
  }
}

export function runHost(cmd: string, args: string[], input: string, cwd?: string, ms = 12000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = nodeSpawn(cmd, args, cwd);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("The host engine timed out."));
    }, ms);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(engineError(error, "The host engine is not on this machine."));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(Buffer.concat(err).toString().slice(0, 180) || "The host engine failed."));
        return;
      }
      resolve(Buffer.concat(out).toString());
    });
    child.stdin.end(input);
  });
}

export async function goBin(folder: string, file: string): Promise<string> {
  const hit = bins.get(folder);
  if (hit) return hit;
  const out = `/tmp/${file}`;
  if (!nodeExists(out)) {
    await runHost("go", ["build", "-o", out, "."], "", `${process.cwd()}/go/${folder}`, 40000);
  }
  bins.set(folder, out);
  return out;
}

export async function pyJson(folder: string, input: string): Promise<unknown> {
  const root = pyPackage(folder);
  if (!root) throw new Error("The Python engine is not on this host.");
  const raw = await runHost("python3", ["-m", `${folder}.engine`], input, root, 4000);
  return JSON.parse(raw) as unknown;
}
