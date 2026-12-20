import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { askGrant, parseGrant, parseRevoke, spendGrant, type StoredGrant } from "@/lib/grant";

const FILE = "/workspace/data/grants.json";
const OLD = "/workspace/data/agent-grants.json";

async function read(): Promise<StoredGrant[]> {
  const { readFile } = await import("node:fs/promises");
  try {
    const rows = JSON.parse(await readFile(FILE, "utf8")) as StoredGrant[];
    if (Array.isArray(rows)) return rows;
  } catch {
    /* first book */
  }
  try {
    const old = JSON.parse(await readFile(OLD, "utf8")) as Array<{ agent?: string; owner?: string; capUsd?: number; signature?: string }>;
    if (!Array.isArray(old)) return [];
    return old.filter((row) => row.agent && row.signature && row.owner).map((row) => ({
      scope: "move",
      subject: row.agent || "",
      capUsd: row.capUsd || 0,
      spentUsd: 0,
      owner: row.owner || "",
      signature: row.signature || "",
      revoked: false,
    }));
  } catch {
    return [];
  }
}

async function write(rows: StoredGrant[]): Promise<void> {
  const { mkdir, writeFile } = await import("node:fs/promises");
  await mkdir("/workspace/data", { recursive: true });
  await writeFile(FILE, JSON.stringify(rows.slice(0, 200)));
}

async function chainMemo(signature: string): Promise<{ owner: string; memo: string } | null> {
  const urls = ["https://api.mainnet-beta.solana.com", "https://api.devnet.solana.com"];
  for (const url of urls) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }],
      }),
    });
    const body = (await res.json()) as { result?: { meta?: { err?: unknown; logMessages?: string[] }; transaction?: { message?: { accountKeys?: Array<string | { pubkey?: string }> } } } };
    const tx = body.result;
    if (!tx || tx.meta?.err) continue;
    const first = tx.transaction?.message?.accountKeys?.[0];
    const owner = typeof first === "string" ? first : first?.pubkey || "";
    if (!owner) continue;
    return { owner, memo: tx.meta?.logMessages?.join("\n") || "" };
  }
  return null;
}

export async function take(subject: string, scope: string, usd: number): Promise<{ leftUsd: number; signature: string }> {
  const rows = await read();
  const gate = spendGrant(rows, { subject, scope, usd });
  if (!gate.ok) throw new Error(gate.why);
  await write(gate.rows);
  return { leftUsd: gate.leftUsd, signature: gate.signature };
}

export async function release(signature: string, usd: number): Promise<void> {
  const amount = Math.round(usd * 100) / 100;
  const rows = await read();
  await write(rows.map((row) => row.signature === signature ? { ...row, spentUsd: Math.max(0, Math.round((row.spentUsd - amount) * 100) / 100) } : row));
}

export async function check(subject: string, scope: string, usd: number): Promise<{ ok: boolean; why: string; leftUsd: number }> {
  const gate = askGrant(await read(), { subject, scope, usd });
  return gate.ok ? { ok: true, why: "Allowed.", leftUsd: gate.leftUsd } : { ok: false, why: gate.why, leftUsd: 0 };
}

export async function list(subject: string): Promise<StoredGrant[]> {
  const rows = await read();
  return subject ? rows.filter((row) => row.subject === subject) : rows;
}

export async function file(signature: string, subject: string): Promise<StoredGrant> {
  const found = await chainMemo(signature);
  const parsed = found ? parseGrant(found.memo) : null;
  if (!found || !parsed || parsed.subject !== subject) throw new Error("That signature is not a grant for this subject. Nothing was accepted.");
  const rows = (await read()).filter((row) => row.signature !== signature);
  const next: StoredGrant = { scope: parsed.scope, subject: parsed.subject, capUsd: parsed.capUsd, spentUsd: 0, owner: found.owner, signature, revoked: false };
  rows.unshift(next);
  await write(rows);
  return next;
}

export async function revoke(signature: string): Promise<StoredGrant> {
  const found = await chainMemo(signature);
  const target = found ? parseRevoke(found.memo) : null;
  if (!found || !target) throw new Error("That signature is not a revoke. Nothing was changed.");
  const rows = await read();
  const row = rows.find((item) => item.signature === target);
  if (!row) throw new Error("That grant is not on file. Nothing was changed.");
  if (row.owner !== found.owner) throw new Error("Only the wallet that signed the grant can revoke it. Nothing was changed.");
  const next = rows.map((item) => item.signature === target ? { ...item, revoked: true } : item);
  await write(next);
  const saved = next.find((item) => item.signature === target);
  if (!saved) throw new Error("That grant is not on file. Nothing was changed.");
  return saved;
}

const subject = z.string().min(2).max(80);
const scope = z.string().regex(/^[a-z][a-z0-9-]{0,24}$/);

export const grantStatus = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ agent: subject.optional(), subject: subject.optional(), scope: scope.optional() }).parse(input))
  .handler(async ({ data }) => {
    const who = data.subject || data.agent || "";
    const gate = await check(who, data.scope || "send", 0);
    const row = (await list(who)).find((item) => !item.revoked);
    return { granted: gate.ok, owner: row?.owner || "", capUsd: row?.capUsd || 0, signature: row?.signature || "", scope: row?.scope || "", leftUsd: gate.leftUsd, why: gate.why };
  });

export const fileGrant = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({
    signature: z.string().min(80).max(90),
    agent: subject.optional(),
    subject: subject.optional(),
  }).parse(input))
  .handler(async ({ data }) => {
    const who = data.subject || data.agent || "";
    if (!who) throw new Error("Name the subject. Nothing was accepted.");
    const row = await file(data.signature, who);
    return { granted: true, owner: row.owner, capUsd: row.capUsd, scope: row.scope, subject: row.subject };
  });

export const grantList = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ subject: z.string().max(80).optional() }).parse(input))
  .handler(async ({ data }) => ({ rows: await list(data.subject || "") }));

export const grantCheck = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ subject, scope, usd: z.number() }).parse(input))
  .handler(async ({ data }) => check(data.subject, data.scope, data.usd));

export const revokeGrant = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ signature: z.string().min(80).max(90) }).parse(input))
  .handler(async ({ data }) => {
    const row = await revoke(data.signature);
    return { revoked: row.revoked, subject: row.subject, scope: row.scope };
  });
