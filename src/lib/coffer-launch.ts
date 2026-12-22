/** Senda server functions for Coffer program launches. The key stays at Coffer. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { hostBook, readTreasuryNote } from "@/lib/host-dir";
import {
  CofferLaunchClient,
  DEFAULT_COFFER_BASE,
  readLaunchJournal,
  type LaunchEstimate,
  type LaunchJournalEntry,
  type LaunchReceipt,
} from "./coffer-launch-core";

const NetworkSchema = z.enum(["devnet", "mainnet-beta"]).default("devnet");

async function resolveApiKey(): Promise<string> {
  const env = (process.env.COFFER_API_KEY || "").trim();
  if (env) return env;
  const text = await readTreasuryNote();
  return text.match(/COFFER API KEY\n(\S+)/)?.[1] ?? "";
}

async function makeClient(): Promise<CofferLaunchClient> {
  const token = await resolveApiKey();
  if (!token) throw new Error("COFFER_API_KEY is not configured on this server.");
  const baseUrl = (process.env.COFFER_API_URL || DEFAULT_COFFER_BASE).trim();
  const capEnv = (process.env.SENDA_LAUNCH_MAX_LAMPORTS || "").trim();
  const maxSpendLamports = /^[1-9][0-9]*$/.test(capEnv) ? BigInt(capEnv) : undefined;
  return new CofferLaunchClient({
    baseUrl,
    token,
    journalPath: hostBook("coffer-launch-journal.json"),
    maxSpendLamports,
  });
}

export const cofferLaunchJournal = createServerFn({ method: "GET" }).handler(
  async (): Promise<LaunchJournalEntry[]> => {
    try {
      return readLaunchJournal(hostBook("coffer-launch-journal.json"));
    } catch {
      return [];
    }
  }
);

const EstimateInput = z.object({
  walletId: z.string().min(1).max(64),
  network: NetworkSchema,
  elfBase64: z.string().min(64),
  maxDataLen: z.number().int().positive().optional(),
  mode: z.enum(["deploy", "upgrade"]).default("deploy"),
});

export const cofferLaunchEstimate = createServerFn({ method: "POST" })
  .validator((input: unknown) => EstimateInput.parse(input))
  .handler(async ({ data }): Promise<LaunchEstimate> => {
    const client = await makeClient();
    return await client.estimate(data);
  });

const DeployInput = z.object({
  walletId: z.string().min(1).max(64),
  walletAddress: z.string().min(32).max(44),
  operationId: z.string().min(8).max(64),
  network: NetworkSchema,
  elfBase64: z.string().min(64),
  maxDataLen: z.number().int().positive().optional(),
  budgetId: z.string().min(3).max(64).optional(),
  confirmMainnetDeploy: z.string().optional(),
});

export const cofferLaunchDeploy = createServerFn({ method: "POST" })
  .validator((input: unknown) => DeployInput.parse(input))
  .handler(async ({ data }): Promise<LaunchReceipt> => {
    const client = await makeClient();
    return await client.deploy(data);
  });

const AuthorityInput = z.object({
  walletId: z.string().min(1).max(64),
  walletAddress: z.string().min(32).max(44),
  operationId: z.string().min(8).max(64),
  programId: z.string().min(32).max(44),
  newAuthority: z.string().min(32).max(44).nullable(),
  network: NetworkSchema,
  confirmMainnetDeploy: z.string().optional(),
});

export const cofferLaunchAuthority = createServerFn({ method: "POST" })
  .validator((input: unknown) => AuthorityInput.parse(input))
  .handler(async ({ data }): Promise<LaunchReceipt> => {
    const client = await makeClient();
    return await client.setAuthority(data);
  });

const CloseBufferInput = z.object({
  walletId: z.string().min(1).max(64),
  walletAddress: z.string().min(32).max(44),
  operationId: z.string().min(8).max(64),
  bufferAddress: z.string().min(32).max(44),
  network: NetworkSchema,
  confirmMainnetDeploy: z.string().optional(),
});

export const cofferLaunchCloseBuffer = createServerFn({ method: "POST" })
  .validator((input: unknown) => CloseBufferInput.parse(input))
  .handler(async ({ data }): Promise<LaunchReceipt> => {
    const client = await makeClient();
    return await client.closeBuffer(data);
  });

const ReconcileInput = z.object({
  walletId: z.string().min(1).max(64),
  operationId: z.string().min(8).max(64),
  network: NetworkSchema,
});

export const cofferLaunchReconcile = createServerFn({ method: "POST" })
  .validator((input: unknown) => ReconcileInput.parse(input))
  .handler(async ({ data }) => {
    const client = await makeClient();
    return await client.reconcile(data);
  });
