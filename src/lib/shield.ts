const LENDERS: Record<string, string> = {
  KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD: "Kamino",
  So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo: "Solend",
  MFv2hWf31Z9kbCa1snEPYctwafyhdvnV7FZnsebVacA: "MarginFi",
};

export type ShieldFlow = { mint: string; owner: string; delta: number };
export type ShieldFlag = { tone: "watch" | "note"; line: string };
export type ShieldHop = { signature: string; time: number | null; err: boolean };
export type ShieldCase = {
  kind: "signature" | "address";
  id: string;
  when: number | null;
  slot: number | null;
  failed: boolean;
  feeSol: number;
  signers: string[];
  programs: string[];
  flows: ShieldFlow[];
  flags: ShieldFlag[];
  hops: ShieldHop[];
  line: string;
};

type TokenBal = { mint?: string; owner?: string; uiTokenAmount?: { uiAmount?: number | null } };
type AccountKey = string | { pubkey?: string; signer?: boolean };
type Instruction = { programId?: string };
type Rpc = (method: string, params: unknown[]) => Promise<unknown>;

export function cleanCaseId(text: string): string {
  const hit = text.trim().match(/[1-9A-HJ-NP-Za-km-z]{32,100}/);
  return hit?.[0] ?? "";
}

export function caseKind(id: string): "signature" | "address" | null {
  if (id.length >= 80) return "signature";
  if (id.length >= 32) return "address";
  return null;
}

export function tokenDeltas(pre: TokenBal[] | undefined, post: TokenBal[] | undefined): ShieldFlow[] {
  const key = (row: TokenBal) => `${row.owner || ""}|${row.mint || ""}`;
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  for (const row of pre ?? []) before.set(key(row), (before.get(key(row)) || 0) + Number(row.uiTokenAmount?.uiAmount || 0));
  for (const row of post ?? []) after.set(key(row), (after.get(key(row)) || 0) + Number(row.uiTokenAmount?.uiAmount || 0));
  const out: ShieldFlow[] = [];
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const [owner, mint] = id.split("|");
    const delta = (after.get(id) || 0) - (before.get(id) || 0);
    if (!mint || Math.abs(delta) < 0.000001) continue;
    out.push({ mint, owner, delta });
  }
  return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export function burstFlag(times: number[]): ShieldFlag | null {
  const ordered = times.filter((n) => n > 0).sort((a, b) => a - b);
  if (ordered.length < 3) return null;
  const span = ordered[ordered.length - 1] - ordered[0];
  if (span > 20) return null;
  return {
    tone: "watch",
    line: `${ordered.length} transactions landed within ${span} seconds. A burst is a reason to read them together. It is not proof of an exploit.`,
  };
}

function programsOf(tx: { transaction?: { message?: { instructions?: Instruction[] } }; meta?: { innerInstructions?: Array<{ instructions?: Instruction[] }> } }): { programs: string[]; inner: number } {
  const programs = new Set<string>();
  let inner = 0;
  const take = (ix: Instruction | undefined) => {
    if (ix?.programId && ix.programId !== "11111111111111111111111111111111") programs.add(ix.programId);
  };
  for (const ix of tx.transaction?.message?.instructions ?? []) take(ix);
  for (const group of tx.meta?.innerInstructions ?? []) {
    for (const ix of group.instructions ?? []) {
      inner += 1;
      take(ix);
    }
  }
  return { programs: [...programs], inner };
}

export function readSignature(id: string, tx: {
  slot?: number;
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    fee?: number;
    computeUnitsConsumed?: number;
    preTokenBalances?: TokenBal[];
    postTokenBalances?: TokenBal[];
    innerInstructions?: Array<{ instructions?: Instruction[] }>;
  };
  transaction?: { message?: { accountKeys?: AccountKey[]; instructions?: Instruction[] } };
} | null): Omit<ShieldCase, "hops"> {
  if (!tx) {
    return {
      kind: "signature",
      id,
      when: null,
      slot: null,
      failed: false,
      feeSol: 0,
      signers: [],
      programs: [],
      flows: [],
      flags: [{ tone: "watch", line: "The chain did not return this signature. It may be too new, on another cluster, or not a signature." }],
      line: "No case was opened.",
    };
  }
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const signers = keys.flatMap((key) => (typeof key === "object" && key.signer && key.pubkey ? [key.pubkey] : []));
  const { programs, inner } = programsOf(tx);
  const flows = tokenDeltas(tx.meta?.preTokenBalances, tx.meta?.postTokenBalances);
  const flags: ShieldFlag[] = [];
  if (tx.meta?.err) flags.push({ tone: "watch", line: "This transaction failed. A failed transaction did not keep a token move." });
  const lenders = programs.map((program) => LENDERS[program]).filter(Boolean);
  if (lenders.length && inner >= 8) {
    flags.push({
      tone: "watch",
      line: `${lenders.join(" and ")} ${lenders.length > 1 ? "are" : "is"} in this transaction, with ${inner} inner instructions. That shape is what a flash loan looks like. The loan is repaid inside the same transaction, so the leftover is what stayed, not what was borrowed.`,
    });
  } else if (lenders.length) {
    flags.push({ tone: "note", line: `${lenders.join(", ")} is in this transaction. A lending program is not, by itself, an exploit.` });
  }
  const big = flows.filter((flow) => Math.abs(flow.delta) >= 1000);
  if (big.length) flags.push({ tone: "watch", line: `${big.length} balance${big.length === 1 ? "" : "s"} moved by 1,000 tokens or more. The chain shows the change. It does not show the reason.` });
  const compute = tx.meta?.computeUnitsConsumed ?? 0;
  if (compute > 400_000) flags.push({ tone: "note", line: `Compute used: ${compute.toLocaleString()}. A heavy transaction is a clue, not a verdict.` });
  if (!flags.length) flags.push({ tone: "note", line: "Nothing in this read matches a lending burst or a large token move. That is not a clean bill of health." });
  return {
    kind: "signature",
    id,
    when: typeof tx.blockTime === "number" ? tx.blockTime : null,
    slot: typeof tx.slot === "number" ? tx.slot : null,
    failed: Boolean(tx.meta?.err),
    feeSol: Number(tx.meta?.fee || 0) / 1_000_000_000,
    signers,
    programs: programs.slice(0, 12),
    flows: flows.slice(0, 16),
    flags,
    line: "This is a read of one transaction. It does not name a person, and it does not recover funds.",
  };
}

async function hopsFor(rpc: Rpc, owner: string, skip: string): Promise<ShieldHop[]> {
  if (owner.length < 32) return [];
  const rows = (await rpc("getSignaturesForAddress", [owner, { limit: 6 }])) as Array<{ signature?: string; blockTime?: number | null; err?: unknown }> | null;
  return (rows ?? [])
    .filter((row) => row.signature && row.signature !== skip)
    .slice(0, 5)
    .map((row) => ({ signature: String(row.signature), time: row.blockTime ?? null, err: Boolean(row.err) }));
}

/** Open a case from a signature or a wallet. The chain is the source. */
export async function openCase(text: string): Promise<ShieldCase> {
  const { rpc } = await import("@/lib/phantom");
  const id = cleanCaseId(text);
  const kind = caseKind(id);
  if (!kind) throw new Error("Paste a signature or a Solana address.");
  if (kind === "signature") {
    const tx = (await rpc("getTransaction", [id, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2, commitment: "confirmed" }])) as Parameters<typeof readSignature>[1];
    const base = readSignature(id, tx);
    const lead = base.flows[0]?.owner || base.signers[0] || "";
    const hops = await hopsFor(rpc, lead, id).catch(() => [] as ShieldHop[]);
    return { ...base, hops };
  }
  const [sigs, lamports] = await Promise.all([
    rpc("getSignaturesForAddress", [id, { limit: 12 }]) as Promise<Array<{ signature?: string; blockTime?: number | null; err?: unknown }> | null>,
    rpc("getBalance", [id, { commitment: "confirmed" }]) as Promise<{ value?: number } | number | null>,
  ]);
  const rows = sigs ?? [];
  const hops = rows.slice(0, 8).map((row) => ({ signature: String(row.signature || ""), time: row.blockTime ?? null, err: Boolean(row.err) })).filter((row) => row.signature);
  const burst = burstFlag(hops.map((hop) => hop.time || 0));
  const sol = typeof lamports === "number" ? lamports : Number(lamports?.value || 0);
  return {
    kind: "address",
    id,
    when: hops[0]?.time ?? null,
    slot: null,
    failed: hops.some((hop) => hop.err),
    feeSol: sol / 1_000_000_000,
    signers: [id],
    programs: [],
    flows: [],
    flags: [
      burst ?? { tone: "note", line: "No burst in the last signatures. Open one of them to read the flows." },
      { tone: "note", line: `${(sol / 1_000_000_000).toFixed(4)} SOL is on this address now. Token moves are inside the signatures, not in this line.` },
    ],
    hops,
    line: "This is a wallet's recent trail. It does not say who owns it, and it does not recover what left.",
  };
}
