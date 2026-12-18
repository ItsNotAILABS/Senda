/** Go fetches the wires. Python ranks them. The TypeScript pull remains if either is missing. */

import { pyPackage, engineError } from "@/lib/host-dir";
import { hostText } from "@/lib/host-io";
import { pyJson } from "@/lib/host-engine";
import type { Headline, NewsDesk } from "@/lib/headlines";

type Feed = { desk: NewsDesk; source: string; url: string };

type Child = {
  stdout: { on: (ev: string, cb: (chunk: Buffer) => void) => void };
  stderr: { on: (ev: string, cb: (chunk: Buffer) => void) => void };
  stdin: { end: (body: string) => void };
  on: (ev: string, cb: (code: unknown) => void) => void;
  kill: () => void;
};

function nodeSpawn(cmd: string, args: string[], cwd?: string): Child {
  const req = Function("return require")() as (id: string) => { spawn: (c: string, a: string[], o: object) => Child };
  return req("node:child_process").spawn(cmd, args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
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

let built = "";

function run(cmd: string, args: string[], input: string, cwd?: string, ms = 14000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = nodeSpawn(cmd, args, cwd);
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("The wire timed out."));
    }, ms);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(engineError(error, "The wire engine is not on this host."));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(Buffer.concat(err).toString().slice(0, 180) || "The wire engine failed."));
        return;
      }
      resolve(Buffer.concat(out).toString());
    });
    child.stdin.end(input);
  });
}

async function binary(): Promise<string> {
  if (built) return built;
  const out = "/tmp/senda-wire";
  if (!nodeExists(out)) {
    const dir = `${process.cwd()}/go/sendawire`;
    await run("go", ["build", "-o", out, "."], "", dir, 40000);
  }
  built = out;
  return out;
}

export async function pullWire(feeds: Feed[]): Promise<Headline[]> {
  const texts = await hostText(feeds.map((feed) => ({ name: `${feed.desk}|${feed.source}`, url: feed.url })));
  if (texts && texts.some((row) => row.body)) {
    const books = texts
      .filter((row) => row.body)
      .map((row) => {
        const [desk, source] = row.name.split("|");
        return { desk, source, body: row.body };
      });
    const body = (await pyJson("senda_wire", JSON.stringify({ books }))) as { ok?: boolean; rows?: Headline[]; error?: string };
    if (body.ok && body.rows?.length) return body.rows;
  }
  const bin = await binary();
  const fetched = await run(bin, [], JSON.stringify({ feeds }), undefined, 16000);
  const root = pyPackage("senda_wire");
  if (!root) throw new Error("The wire ranker is not on this host.");
  const ranked = await run("python3", ["-m", "senda_wire.engine"], fetched, root, 4000);
  const body = JSON.parse(ranked) as { ok?: boolean; rows?: Headline[]; error?: string };
  if (!body.ok || !Array.isArray(body.rows)) throw new Error(body.error || "The wire did not rank.");
  return body.rows;
}
