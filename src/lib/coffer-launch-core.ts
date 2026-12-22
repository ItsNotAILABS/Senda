/**
 * Server-side Coffer program launch client for Senda.
 * The signing key stays at Coffer. This file never imports, stores, or exports a private key or seed.
 * Enforces:
 * - devnet by default; mainnet-beta refused unless explicit owner confirmation string matches
 * - spend cap check against estimated peak SOL cost before broadcast
 * - journal-before-broadcast (atomic record per operationId)
 * - reconciliation by operationId / signature via Coffer
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const DEFAULT_COFFER_BASE = "https://coffer.pocketnova.app/v1";
export const DEFAULT_LAUNCH_CAP_LAMPORTS = 6_000_000_000n; // 6 SOL default cap per launch op
const OP_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;

export type LaunchNetwork = "devnet" | "mainnet-beta";
export type LaunchAction = "deploy" | "upgrade" | "set-authority" | "close-buffer";

export type LaunchEstimate = {
  network: LaunchNetwork;
  genesisHash: string;
  elfSha256: string;
  mode: "deploy" | "upgrade";
  elfBytes: number;
  maxDataLen: number;
  chunkCount: number;
  programRentLamports: string;
  programDataRentLamports: string;
  bufferRentLamports: string;
  estimatedFeeLamports: string;
  peakRequiredLamports: string;
  netCostLamports: string;
  peakRequiredSol: string;
  netCostSol: string;
};

export type LaunchReceipt = {
  schema: string;
  timestamp: string;
  operationId: string;
  network: LaunchNetwork;
  genesisHash: string;
  action: LaunchAction;
  wallet: string;
  programId: string | null;
  programDataAddress?: string | null;
  bufferAddress?: string | null;
  upgradeAuthority?: string | null;
  elfSha256?: string | null;
  signature: string;
  slot: number | null;
  confirmationStatus: string | null;
  costs?: {
    balanceBeforeLamports?: string;
    balanceAfterLamports?: string;
    netCostLamports?: string;
    reclaimedLamports?: string;
  } | null;
  policyId?: string | null;
  budgetId?: string | null;
};

export type LaunchJournalEntry = {
  operationId: string;
  walletId: string;
  walletAddress?: string;
  network: LaunchNetwork;
  action: LaunchAction;
  state: "pending-broadcast" | "confirmed" | "failed" | "ambiguous";
  programId?: string | null;
  bufferAddress?: string | null;
  newAuthority?: string | null;
  elfSha256?: string | null;
  estimatedPeakLamports?: string;
  signature?: string | null;
  slot?: number | null;
  netCostLamports?: string | null;
  error?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CofferLaunchClientOptions = {
  baseUrl?: string;
  token: string;
  journalPath: string;
  maxSpendLamports?: bigint;
  fetchImpl?: typeof fetch;
};

export function validateOperationId(opId: string): string {
  if (!OP_ID_RE.test(opId)) {
    throw new Error("Use a stable 8-64 character operationId ([a-zA-Z0-9_-]).");
  }
  return opId;
}

export function sha256Base64Elf(elfBase64: string): string {
  const buf = Buffer.from(elfBase64, "base64");
  if (buf.length < 64 || buf[0] !== 0x7f || buf[1] !== 0x45 || buf[2] !== 0x4c || buf[3] !== 0x46) {
    throw new Error("Program binary must be a valid ELF (.so) encoded as base64.");
  }
  return createHash("sha256").update(buf).digest("hex");
}

export function enforceMainnetGate(params: {
  network: LaunchNetwork;
  operationId: string;
  walletAddress: string;
  confirmMainnetDeploy?: string;
}): void {
  if (params.network !== "mainnet-beta") return;
  const expected = `mainnet-beta:${params.operationId}:${params.walletAddress}`;
  if (params.confirmMainnetDeploy !== expected) {
    throw new Error(
      `Mainnet launch refused. Explicit owner confirmation required: ${expected}`
    );
  }
}

export function enforceLaunchSpendCap(estimatedLamports: string | bigint, capLamports: bigint): void {
  const est = typeof estimatedLamports === "bigint" ? estimatedLamports : BigInt(estimatedLamports);
  if (est > capLamports) {
    throw new Error(
      `Launch refused by Senda spend cap: estimated ${est.toString()} lamports exceeds cap ${capLamports.toString()} lamports.`
    );
  }
}

export function readLaunchJournal(journalPath: string): LaunchJournalEntry[] {
  if (!existsSync(journalPath)) return [];
  try {
    const raw = JSON.parse(readFileSync(journalPath, "utf8"));
    return Array.isArray(raw) ? (raw as LaunchJournalEntry[]) : [];
  } catch {
    return [];
  }
}

function saveLaunchJournal(journalPath: string, entries: LaunchJournalEntry[]): void {
  mkdirSync(dirname(journalPath), { recursive: true });
  writeFileSync(journalPath, JSON.stringify(entries, null, 2) + "\n", { mode: 0o600 });
}

function journalBeforeBroadcast(journalPath: string, entry: LaunchJournalEntry): void {
  const entries = readLaunchJournal(journalPath);
  const existing = entries.find((e) => e.operationId === entry.operationId);
  if (existing) {
    throw new Error(
      `Operation "${entry.operationId}" is already journaled (state=${existing.state}). Reconcile by signature instead of re-broadcasting.`
    );
  }
  entries.unshift(entry);
  saveLaunchJournal(journalPath, entries.slice(0, 200));
}

function updateJournalEntry(
  journalPath: string,
  operationId: string,
  patch: Partial<LaunchJournalEntry>
): LaunchJournalEntry {
  const entries = readLaunchJournal(journalPath);
  const idx = entries.findIndex((e) => e.operationId === operationId);
  if (idx === -1) throw new Error(`Journal entry not found for "${operationId}".`);
  const updated: LaunchJournalEntry = {
    ...entries[idx],
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  entries[idx] = updated;
  saveLaunchJournal(journalPath, entries);
  return updated;
}

export class CofferLaunchClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly journalPath: string;
  private readonly maxSpendLamports: bigint;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: CofferLaunchClientOptions) {
    if (!opts.token || opts.token.trim().length < 8) {
      throw new Error("Coffer API key is required. The signing key stays at Coffer.");
    }
    this.baseUrl = (opts.baseUrl || DEFAULT_COFFER_BASE).replace(/\/+$/, "");
    this.token = opts.token.trim();
    this.journalPath = opts.journalPath;
    this.maxSpendLamports = opts.maxSpendLamports ?? DEFAULT_LAUNCH_CAP_LAMPORTS;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init?.headers as Record<string, string> | undefined),
        authorization: `Bearer ${this.token}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(120_000),
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    if (!res.ok) {
      throw new Error(body.message || body.error || `Coffer refused (${res.status}).`);
    }
    return body as T;
  }

  async estimate(params: {
    walletId: string;
    network?: LaunchNetwork;
    elfBase64: string;
    maxDataLen?: number;
    mode?: "deploy" | "upgrade";
  }): Promise<LaunchEstimate> {
    const network: LaunchNetwork = params.network ?? "devnet";
    sha256Base64Elf(params.elfBase64);
    return await this.request<LaunchEstimate>(`/wallets/${encodeURIComponent(params.walletId)}/estimate`, {
      method: "POST",
      body: JSON.stringify({
        network,
        elfBase64: params.elfBase64,
        maxDataLen: params.maxDataLen,
        mode: params.mode ?? "deploy",
      }),
    });
  }

  async deploy(params: {
    walletId: string;
    walletAddress: string;
    operationId: string;
    network?: LaunchNetwork;
    elfBase64: string;
    maxDataLen?: number;
    budgetId?: string;
    confirmMainnetDeploy?: string;
  }): Promise<LaunchReceipt> {
    const network: LaunchNetwork = params.network ?? "devnet";
    const operationId = validateOperationId(params.operationId);
    const elfSha256 = sha256Base64Elf(params.elfBase64);

    enforceMainnetGate({
      network,
      operationId,
      walletAddress: params.walletAddress,
      confirmMainnetDeploy: params.confirmMainnetDeploy,
    });

    // 1. Pre-flight estimate & Senda spend cap check
    const est = await this.estimate({
      walletId: params.walletId,
      network,
      elfBase64: params.elfBase64,
      maxDataLen: params.maxDataLen,
      mode: "deploy",
    });
    enforceLaunchSpendCap(est.peakRequiredLamports, this.maxSpendLamports);

    // 2. Journal before broadcast
    const nowIso = new Date().toISOString();
    journalBeforeBroadcast(this.journalPath, {
      operationId,
      walletId: params.walletId,
      walletAddress: params.walletAddress,
      network,
      action: "deploy",
      state: "pending-broadcast",
      elfSha256,
      estimatedPeakLamports: est.peakRequiredLamports,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // 3. Call Coffer server-side signer
    try {
      const receipt = await this.request<LaunchReceipt>(
        `/wallets/${encodeURIComponent(params.walletId)}/deploy`,
        {
          method: "POST",
          headers: { "idempotency-key": operationId },
          body: JSON.stringify({
            network,
            operationId,
            elfBase64: params.elfBase64,
            maxDataLen: params.maxDataLen,
            budgetId: params.budgetId,
            confirmDeploy: `${network}:deploy:${elfSha256}`,
            confirmMainnetDeploy: params.confirmMainnetDeploy,
          }),
        }
      );
      updateJournalEntry(this.journalPath, operationId, {
        state: "confirmed",
        programId: receipt.programId,
        bufferAddress: receipt.bufferAddress ?? null,
        signature: receipt.signature,
        slot: receipt.slot,
        netCostLamports: receipt.costs?.netCostLamports ?? null,
      });
      return receipt;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateJournalEntry(this.journalPath, operationId, {
        state: /timeout|abort|network|fetch/i.test(msg) ? "ambiguous" : "failed",
        error: msg.slice(0, 240),
      });
      throw err;
    }
  }

  async upgrade(params: {
    walletId: string;
    walletAddress: string;
    operationId: string;
    programId: string;
    network?: LaunchNetwork;
    elfBase64: string;
    budgetId?: string;
    confirmMainnetDeploy?: string;
  }): Promise<LaunchReceipt> {
    const network: LaunchNetwork = params.network ?? "devnet";
    const operationId = validateOperationId(params.operationId);
    const elfSha256 = sha256Base64Elf(params.elfBase64);

    enforceMainnetGate({
      network,
      operationId,
      walletAddress: params.walletAddress,
      confirmMainnetDeploy: params.confirmMainnetDeploy,
    });

    const est = await this.estimate({
      walletId: params.walletId,
      network,
      elfBase64: params.elfBase64,
      mode: "upgrade",
    });
    enforceLaunchSpendCap(est.peakRequiredLamports, this.maxSpendLamports);

    const nowIso = new Date().toISOString();
    journalBeforeBroadcast(this.journalPath, {
      operationId,
      walletId: params.walletId,
      walletAddress: params.walletAddress,
      network,
      action: "upgrade",
      state: "pending-broadcast",
      programId: params.programId,
      elfSha256,
      estimatedPeakLamports: est.peakRequiredLamports,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const receipt = await this.request<LaunchReceipt>(
        `/wallets/${encodeURIComponent(params.walletId)}/upgrade`,
        {
          method: "POST",
          headers: { "idempotency-key": operationId },
          body: JSON.stringify({
            network,
            operationId,
            programId: params.programId,
            elfBase64: params.elfBase64,
            budgetId: params.budgetId,
            confirmDeploy: `${network}:upgrade:${params.programId}:${elfSha256}`,
            confirmMainnetDeploy: params.confirmMainnetDeploy,
          }),
        }
      );
      updateJournalEntry(this.journalPath, operationId, {
        state: "confirmed",
        signature: receipt.signature,
        slot: receipt.slot,
        netCostLamports: receipt.costs?.netCostLamports ?? null,
      });
      return receipt;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateJournalEntry(this.journalPath, operationId, {
        state: /timeout|abort|network|fetch/i.test(msg) ? "ambiguous" : "failed",
        error: msg.slice(0, 240),
      });
      throw err;
    }
  }

  async setAuthority(params: {
    walletId: string;
    walletAddress: string;
    operationId: string;
    programId: string;
    newAuthority: string | null;
    network?: LaunchNetwork;
    budgetId?: string;
    confirmMainnetDeploy?: string;
  }): Promise<LaunchReceipt> {
    const network: LaunchNetwork = params.network ?? "devnet";
    const operationId = validateOperationId(params.operationId);

    enforceMainnetGate({
      network,
      operationId,
      walletAddress: params.walletAddress,
      confirmMainnetDeploy: params.confirmMainnetDeploy,
    });

    const target = params.newAuthority ?? "IMMUTABLE";
    const nowIso = new Date().toISOString();
    journalBeforeBroadcast(this.journalPath, {
      operationId,
      walletId: params.walletId,
      walletAddress: params.walletAddress,
      network,
      action: "set-authority",
      state: "pending-broadcast",
      programId: params.programId,
      newAuthority: params.newAuthority,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const receipt = await this.request<LaunchReceipt>(
        `/wallets/${encodeURIComponent(params.walletId)}/authority`,
        {
          method: "POST",
          headers: { "idempotency-key": operationId },
          body: JSON.stringify({
            network,
            operationId,
            programId: params.programId,
            newAuthority: params.newAuthority,
            budgetId: params.budgetId,
            confirmDeploy: `${network}:set-authority:${params.programId}:${target}`,
            confirmMainnetDeploy: params.confirmMainnetDeploy,
          }),
        }
      );
      updateJournalEntry(this.journalPath, operationId, {
        state: "confirmed",
        signature: receipt.signature,
        slot: receipt.slot,
      });
      return receipt;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateJournalEntry(this.journalPath, operationId, {
        state: /timeout|abort|network|fetch/i.test(msg) ? "ambiguous" : "failed",
        error: msg.slice(0, 240),
      });
      throw err;
    }
  }

  async closeBuffer(params: {
    walletId: string;
    walletAddress: string;
    operationId: string;
    bufferAddress: string;
    recipient?: string;
    network?: LaunchNetwork;
    budgetId?: string;
    confirmMainnetDeploy?: string;
  }): Promise<LaunchReceipt> {
    const network: LaunchNetwork = params.network ?? "devnet";
    const operationId = validateOperationId(params.operationId);

    enforceMainnetGate({
      network,
      operationId,
      walletAddress: params.walletAddress,
      confirmMainnetDeploy: params.confirmMainnetDeploy,
    });

    const nowIso = new Date().toISOString();
    journalBeforeBroadcast(this.journalPath, {
      operationId,
      walletId: params.walletId,
      walletAddress: params.walletAddress,
      network,
      action: "close-buffer",
      state: "pending-broadcast",
      bufferAddress: params.bufferAddress,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const receipt = await this.request<LaunchReceipt>(
        `/wallets/${encodeURIComponent(params.walletId)}/close-buffer`,
        {
          method: "POST",
          headers: { "idempotency-key": operationId },
          body: JSON.stringify({
            network,
            operationId,
            bufferAddress: params.bufferAddress,
            recipient: params.recipient,
            budgetId: params.budgetId,
            confirmDeploy: `${network}:close-buffer:${params.bufferAddress}`,
            confirmMainnetDeploy: params.confirmMainnetDeploy,
          }),
        }
      );
      updateJournalEntry(this.journalPath, operationId, {
        state: "confirmed",
        signature: receipt.signature,
        slot: receipt.slot,
      });
      return receipt;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      updateJournalEntry(this.journalPath, operationId, {
        state: /timeout|abort|network|fetch/i.test(msg) ? "ambiguous" : "failed",
        error: msg.slice(0, 240),
      });
      throw err;
    }
  }

  async reconcile(params: {
    walletId: string;
    operationId: string;
    network?: LaunchNetwork;
  }): Promise<{
    operationId: string;
    signature: string;
    state: string;
    slot: number | null;
    programId?: string | null;
  }> {
    const network: LaunchNetwork = params.network ?? "devnet";
    const operationId = validateOperationId(params.operationId);
    const status = await this.request<{
      operationId: string;
      signature: string;
      state: string;
      slot: number | null;
      programId?: string | null;
    }>(
      `/wallets/${encodeURIComponent(params.walletId)}/operations/${encodeURIComponent(operationId)}?network=${network}`
    );
    const entries = readLaunchJournal(this.journalPath);
    if (entries.some((e) => e.operationId === operationId)) {
      const mapped =
        status.state === "finalized"
          ? "confirmed"
          : status.state === "failed-finalized" || status.state === "expired-unresolved"
          ? "failed"
          : "ambiguous";
      updateJournalEntry(this.journalPath, operationId, {
        state: mapped,
        signature: status.signature,
        slot: status.slot,
        programId: status.programId ?? undefined,
      });
    }
    return status;
  }

  async getReceipt(walletId: string, operationId: string): Promise<LaunchReceipt> {
    return await this.request<LaunchReceipt>(
      `/wallets/${encodeURIComponent(walletId)}/receipts/${encodeURIComponent(validateOperationId(operationId))}`
    );
  }
}
