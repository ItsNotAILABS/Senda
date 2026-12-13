import { createServerFn } from "@tanstack/react-start";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

function pyRoot(): string | null {
  const roots = [join(process.cwd(), "py"), "/workspace/py"];
  return roots.find((dir) => existsSync(join(dir, "senda_cover", "engine.py"))) ?? null;
}

function run(payload: { tokenRent: number; systemRent: number; fee: number; tokens: number }): Promise<number> {
  const root = pyRoot();
  if (!root) return Promise.reject(new Error("no python"));
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-m", "senda_cover.engine"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("timeout"));
    }, 3000);
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error("cover engine failed"));
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(out).toString()) as { lamports?: number };
        if (!(Number(parsed.lamports) > 0)) throw new Error("bad cover");
        resolve(Number(parsed.lamports));
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

/** The SOL that must sit in a new code. The amount being sent is not part of it. */
export const coverQuote = createServerFn({ method: "POST" })
  .validator((body: { tokenRent: number; systemRent: number; fee?: number; tokens?: number }) => body)
  .handler(async ({ data }) => {
    const lamports = await run({
      tokenRent: data.tokenRent,
      systemRent: data.systemRent,
      fee: data.fee ?? 10_000,
      tokens: data.tokens ?? 1,
    });
    return { lamports, sol: lamports / 1_000_000_000 };
  });
