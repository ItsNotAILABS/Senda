/** Coffer wallets for agents. The secret stays at Coffer. This file never exports a key. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const BASE = "https://coffer.pocketnova.app/v1";

export type CofferWallet = {
  id: string;
  address: string;
  network: "devnet" | "mainnet-beta";
  type: string;
  label: string;
  created: boolean;
};

const Ask = z.object({
  label: z.string().min(2).max(48),
  network: z.enum(["devnet", "mainnet-beta"]),
  type: z.enum(["agent", "operational", "burner"]),
});

type Listed = { id?: string; type?: string; network?: string; label?: string; address?: string };

export function matchWallet(wallets: Listed[], want: { type: string; network: string; label: string }): Listed | null {
  return wallets.find((row) => row.id && row.address && row.type === want.type && row.network === want.network && row.label === want.label) ?? null;
}

async function apiKey(): Promise<string> {
  const env = (process.env.COFFER_API_KEY || "").trim();
  if (env) return env;
  try {
    const { readFile } = await import("node:fs/promises");
    const text = await readFile("/workspace/artifacts/senda-treasury-keys.txt", "utf8");
    return text.match(/COFFER API KEY\n(\S+)/)?.[1] ?? "";
  } catch {
    return "";
  }
}

async function coffer(path: string, token: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.headers as Record<string, string> | undefined),
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    signal: AbortSignal.timeout(12000),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string; code?: string };
  if (!res.ok) throw new Error(body.message || body.error || body.code || "Coffer refused.");
  return body;
}

function asWallet(body: unknown): Listed {
  if (!body || typeof body !== "object") return {};
  const row = body as Listed & { wallet?: Listed };
  if (row.wallet?.id && row.wallet.address) return row.wallet;
  return row;
}

async function listAll(token: string): Promise<Listed[]> {
  const out: Listed[] = [];
  let offset = 0;
  for (let page = 0; page < 8; page += 1) {
    const listed = (await coffer(`/wallets?limit=100&offset=${offset}`, token)) as { wallets?: Listed[]; total?: number };
    const rows = listed.wallets ?? [];
    out.push(...rows);
    offset += rows.length;
    if (!rows.length || rows.length < 100 || (typeof listed.total === "number" && offset >= listed.total)) break;
  }
  return out;
}

export type CofferListed = {
  id: string;
  address: string;
  network: "devnet" | "mainnet-beta";
  type: string;
  label: string;
};

export const listCofferWallets = createServerFn({ method: "GET" }).handler(async (): Promise<CofferListed[]> => {
  const token = await apiKey();
  if (!token) return [];
  const listed = await listAll(token);
  return listed
    .filter((row) => row.id && row.address)
    .map((row) => ({
      id: row.id || "",
      address: row.address || "",
      network: row.network === "mainnet-beta" ? "mainnet-beta" : "devnet",
      type: row.type || "agent",
      label: row.label || "Coffer",
    }));
});

export const PRODUCTION = [
  { role: "trading", label: "Senda trading", purpose: "Production trading. This address does not change when you switch." },
  { role: "transfers", label: "Senda transfers", purpose: "Production transfers. Sends leave this address." },
  { role: "bank", label: "Senda bank", purpose: "Production bank. House money stays on this address." },
  { role: "neobank", label: "Senda neobank", purpose: "Production neobank. Funding and withdrawal use this address." },
] as const;

export type ProductionRole = (typeof PRODUCTION)[number]["role"];

/** The address for a job, if it already exists. A second spin must return this, not a new wallet. */
export function pickProduction(wallets: Listed[], label: string, network: string): Listed | null {
  return matchWallet(wallets, { type: "operational", network, label });
}

export type ProductionWallet = CofferListed & { role: ProductionRole; purpose: string; created: boolean };

async function openProduction(token: string, network: "devnet" | "mainnet-beta"): Promise<ProductionWallet[]> {
  const listed = await listAll(token);
  const out: ProductionWallet[] = [];
  for (const role of PRODUCTION) {
    const found = pickProduction(listed, role.label, network);
    if (found?.id && found.address) {
      out.push({
        id: found.id,
        address: found.address,
        network,
        type: "operational",
        label: role.label,
        role: role.role,
        purpose: role.purpose,
        created: false,
      });
      continue;
    }
    const made = asWallet(await coffer("/wallets", token, {
      method: "POST",
      headers: { "idempotency-key": `senda-production-${role.role}-${network}` },
      body: JSON.stringify({ type: "operational", label: role.label, purpose: role.purpose, network }),
    }));
    if (!made.id || !made.address) throw new Error(`${role.label} did not open. Nothing else was replaced.`);
    listed.push(made);
    out.push({
      id: made.id,
      address: made.address,
      network,
      type: "operational",
      label: role.label,
      role: role.role,
      purpose: role.purpose,
      created: true,
    });
  }
  return out;
}

export const ensureHoldWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ network: z.enum(["devnet", "mainnet-beta"]) }).parse(input))
  .handler(async ({ data }): Promise<CofferListed> => {
    const token = await apiKey();
    if (!token) throw new Error("COFFER_API_KEY is not set. No long-term wallet was opened.");
    const listed = await listAll(token);
    const found = pickProduction(listed, "Senda hold", data.network);
    if (found?.id && found.address) {
      return { id: found.id, address: found.address, network: data.network, type: "operational", label: "Senda hold" };
    }
    const made = asWallet(await coffer("/wallets", token, {
      method: "POST",
      headers: { "idempotency-key": `senda-hold-${data.network}` },
      body: JSON.stringify({
        type: "operational",
        label: "Senda hold",
        purpose: "Long-term hold. Not a child of the spend cap. Trading wallets cannot spend this address.",
        network: data.network,
      }),
    }));
    if (!made.id || !made.address) throw new Error("The long-term wallet did not open.");
    return { id: made.id, address: made.address, network: data.network, type: "operational", label: "Senda hold" };
  });

export const ensureProductionWallets = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ network: z.enum(["devnet", "mainnet-beta"]) }).parse(input))
  .handler(async ({ data }): Promise<ProductionWallet[]> => {
    const token = await apiKey();
    if (!token) throw new Error("COFFER_API_KEY is not set. No production wallet was opened.");
    return openProduction(token, data.network);
  });

/** 500_000_000 base units. 0.5 SOL, or 500 USDC. Coffer judges this on every build inside the nest. */
export const SPEND_CAP_RAW = "500000000";

export type SpendNest = {
  id: string;
  address: string;
  network: "devnet" | "mainnet-beta";
  spendCapRaw: string;
  children: { role: ProductionRole; id: string; address: string; label: string }[];
};

export const ensureSpendNest = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ network: z.enum(["devnet", "mainnet-beta"]) }).parse(input))
  .handler(async ({ data }): Promise<SpendNest> => {
    const token = await apiKey();
    if (!token) throw new Error("COFFER_API_KEY is not set. No limit was set.");
    await openProduction(token, data.network);
    const listed = await listAll(token);
    let parent = listed.find((row) => row.type === "nested" && row.label === "Senda limits" && (row.network || data.network) === data.network);
    if (!parent?.id) {
      const made = asWallet(await coffer("/wallets", token, {
        method: "POST",
        headers: { "idempotency-key": `senda-limits-${data.network}` },
        body: JSON.stringify({
          type: "nested",
          label: "Senda limits",
          purpose: "Cap on every build from a production wallet. The child addresses do not change.",
          network: data.network,
          policy: {
            allowed_types: ["operational", "agent", "token"],
            spend_cap_raw: SPEND_CAP_RAW,
            max_depth: 1,
          },
        }),
      }));
      if (!made.id) throw new Error("The limit wallet did not open. No wallet was replaced.");
      parent = made;
    }
    const children: SpendNest["children"] = [];
    for (const role of PRODUCTION) {
      const child = pickProduction(listed, role.label, data.network);
      if (!child?.id || !child.address) continue;
      try {
        await coffer(`/wallets/${parent.id}/children`, token, {
          method: "POST",
          body: JSON.stringify({ wallet_id: child.id }),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!/already/i.test(message)) throw error;
      }
      children.push({ role: role.role, id: child.id, address: child.address, label: role.label });
    }
    return {
      id: parent.id,
      address: parent.address || "",
      network: data.network,
      spendCapRaw: SPEND_CAP_RAW,
      children,
    };
  });

export const cofferWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => Ask.parse(input))
  .handler(async ({ data }): Promise<CofferWallet> => {
    const token = await apiKey();
    if (!token) throw new Error("COFFER_API_KEY is not set. The agent has no wallet.");
    const listed = await listAll(token);
    const found = matchWallet(listed, data);
    if (found?.id && found.address) {
      return { id: found.id, address: found.address, network: data.network, type: data.type, label: data.label, created: false };
    }
    const purpose = data.type === "agent" ? "Senda agent. The key stays at Coffer." : "Senda wallet. The key stays at Coffer.";
    const body = data.type === "agent"
      ? { type: "agent", label: data.label, purpose, network: data.network, agent_identity: data.label }
      : { type: data.type, label: data.label, purpose, network: data.network };
    const made = asWallet(await coffer("/wallets", token, { method: "POST", body: JSON.stringify(body) }));
    if (!made.id || !made.address) throw new Error("Coffer did not return an address.");
    return { id: made.id, address: made.address, network: data.network, type: data.type, label: data.label, created: true };
  });
