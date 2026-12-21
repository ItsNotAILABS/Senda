import { SENDA_USDC } from "./senda-receive.ts";

const LENDERS: Record<string, string> = {
  KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD: "Kamino",
  So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo: "Solend",
  MFv2hWf31Z9kbCa1snEPYctwafyhdvnV7FZnsebVacA: "MarginFi",
};

export type ShieldFlow = { mint: string; owner: string; delta: number };
export type ShieldFlag = { tone: "watch" | "note"; line: string };
export type ShieldHop = { signature: string; time: number | null; err: boolean };
export type ShieldMove = { address: string; sol: number; signer: boolean };
export type ShieldStep = { program: string; line: string };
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
  moves: ShieldMove[];
  steps: ShieldStep[];
  logs: string[];
  line: string;
};

type TokenBal = { mint?: string; owner?: string; uiTokenAmount?: { uiAmount?: number | null } };
type AccountKey = string | { pubkey?: string; signer?: boolean };
type Instruction = { programId?: string; parsed?: { type?: string; info?: Record<string, unknown> } };
type Rpc = (method: string, params: unknown[]) => Promise<unknown>;

const PROGRAMS: Record<string, string> = {
  "11111111111111111111111111111111": "System",
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "Token",
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: "Token-2022",
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: "Associated token",
  ComputeBudget111111111111111111111111111111: "Compute budget",
  MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr: "Memo",
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: "Jupiter",
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": "Pump",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium",
  KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD: "Kamino",
  So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo: "Solend",
  MFv2hWf31Z9kbCa1snEPYctwafyhdvnV7FZnsebVacA: "MarginFi",
};

export function programName(id: string): string {
  return PROGRAMS[id] || "";
}

function keyAddress(key: AccountKey | undefined): string {
  if (!key) return "";
  return typeof key === "string" ? key : key.pubkey || "";
}

/** SOL that actually moved. The signature fee is put back on the fee payer so it is not counted as value. */
export function solMoves(keys: AccountKey[], pre: number[] | undefined, post: number[] | undefined, fee = 0): ShieldMove[] {
  if (!pre || !post) return [];
  const feeAt = Math.max(0, keys.findIndex((key) => typeof key === "object" && key.signer));
  const out: ShieldMove[] = [];
  const n = Math.min(pre.length, post.length, keys.length);
  for (let i = 0; i < n; i += 1) {
    let lamports = Number(post[i] || 0) - Number(pre[i] || 0);
    if (i === feeAt) lamports += Number(fee || 0);
    if (Math.abs(lamports) < 5_000) continue;
    const address = keyAddress(keys[i]);
    if (!address) continue;
    const signer = typeof keys[i] === "object" && Boolean((keys[i] as { signer?: boolean }).signer);
    out.push({ address, sol: lamports / 1_000_000_000, signer });
  }
  return out.sort((a, b) => Math.abs(b.sol) - Math.abs(a.sol));
}

const KNOWN: Record<string, string> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "USDT",
  So11111111111111111111111111111111111111112: "SOL",
};

function clip(value: unknown): string {
  const text = typeof value === "string" ? value : "";
  if (text.length < 12) return text;
  return `${text.slice(0, 4)}…${text.slice(-4)}`;
}

function mintName(id: unknown): string {
  const text = typeof id === "string" ? id : "";
  return KNOWN[text] || clip(text) || "token";
}

function stepLine(ix: Instruction): string {
  const parsed = ix.parsed;
  const type = parsed?.type || "";
  const info = parsed?.info || {};
  const lamports = Number(info.lamports);
  if ((type === "transfer" || type === "transferWithSeed") && lamports > 0) {
    return `${(lamports / 1_000_000_000).toFixed(6)} SOL from ${clip(info.source)} to ${clip(info.destination)}`;
  }
  const token = info.tokenAmount as { uiAmountString?: string } | undefined;
  const shown = token?.uiAmountString || (typeof info.amount === "string" ? info.amount : "");
  if ((type === "transfer" || type === "transferChecked") && shown) {
    const name = mintName(info.mint);
    return `${shown}${name && name !== "token" ? ` ${name}` : ""} from ${clip(info.source)} to ${clip(info.destination)}`;
  }
  if (type === "createAccount" || type === "create") return `Opened ${clip(info.newAccount || info.account)}`;
  if (type === "closeAccount") return `Closed ${clip(info.account)}`;
  if (type === "burn" || type === "burnChecked") return `Burned ${shown || "tokens"} ${mintName(info.mint)}`;
  if (type === "mintTo" || type === "mintToChecked") return `Minted ${shown || "tokens"} ${mintName(info.mint)}`;
  if (type) return type.replace(/([A-Z])/g, " $1").replace(/_/g, " ").trim();
  return programName(ix.programId || "") || "Instruction";
}

export function readSteps(list: Instruction[] | undefined): ShieldStep[] {
  return (list ?? []).slice(0, 24).map((ix) => ({
    program: programName(ix.programId || "") || (ix.programId ? `${ix.programId.slice(0, 4)}…${ix.programId.slice(-4)}` : "Program"),
    line: stepLine(ix),
  }));
}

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

/** A reader, not the fee. senda_ticket owns the 10 bps. This only recognizes the shape. */
export function bearerFundFlag(flows: ShieldFlow[]): ShieldFlag | null {
  const byMint = new Map<string, ShieldFlow[]>();
  for (const flow of flows) {
    if (flow.delta <= 0) continue;
    const rows = byMint.get(flow.mint) ?? [];
    rows.push(flow);
    byMint.set(flow.mint, rows);
  }
  for (const rows of byMint.values()) {
    if (rows.length < 2) continue;
    const sorted = [...rows].sort((a, b) => a.delta - b.delta);
    const small = sorted[0];
    const large = sorted[sorted.length - 1];
    const whole = small.delta + large.delta;
    if (!(whole > 0)) continue;
    const bps = Math.round((small.delta / whole) * 10_000);
    if (bps < 8 || bps > 12) continue;
    const where = small.owner === SENDA_USDC ? " The smaller credit landed on the desk fee account." : "";
    return {
      tone: "note",
      line: `Two credits of the same mint split near 0.10%. That is the shape of a bearer fund: the fee left before the ticket was funded.${where} SendaShield is reading it. It does not hide the move.`,
    };
  }
  return null;
}

/** SOL that rides inside a ticket. The signature fee stays on the fee payer and is not this. */
export function engineFlag(keys: AccountKey[], pre: number[] | undefined, post: number[] | undefined): ShieldFlag | null {
  if (!pre || !post || pre.length !== post.length || pre.length === 0) return null;
  const marked = keys.findIndex((key) => typeof key === "object" && key.signer);
  const feePayer = marked >= 0 ? marked : 0;
  for (let i = 0; i < pre.length; i += 1) {
    if (i === feePayer) continue;
    const gain = Number(post[i] || 0) - Number(pre[i] || 0);
    if (gain < 1_000_000 || gain > 5_000_000) continue;
    const sol = (gain / 1_000_000_000).toFixed(4);
    return { tone: "note", line: `${sol} SOL landed on an account that did not pay the signature. That is the shape of the capsule engine, not a charge. SendaShield is only reading it.` };
  }
  return null;
}

/** One account of a mint went to zero and another gained almost all of it. Not the 0.10% fee credit. */
export function sweepFlag(pre: TokenBal[] | undefined, post: TokenBal[] | undefined): ShieldFlag | null {
  const before = new Map<string, number>();
  const after = new Map<string, number>();
  const add = (rows: TokenBal[] | undefined, into: Map<string, number>) => {
    for (const row of rows ?? []) {
      const id = `${row.mint || ""}|${row.owner || ""}`;
      if (!row.mint) continue;
      into.set(id, (into.get(id) || 0) + Number(row.uiTokenAmount?.uiAmount || 0));
    }
  };
  add(pre, before);
  add(post, after);
  const mints = new Set([...before.keys(), ...after.keys()].map((id) => id.split("|")[0]).filter(Boolean));
  for (const mint of mints) {
    let left = 0;
    let gained = 0;
    for (const [id, was] of before) {
      if (!id.startsWith(`${mint}|`)) continue;
      const now = after.get(id) || 0;
      const down = was - now;
      if (was > 0.01 && now <= 0.000001 && down > left) left = down;
      const up = now - was;
      if (up > gained) gained = up;
    }
    for (const [id, now] of after) {
      if (!id.startsWith(`${mint}|`) || before.has(id)) continue;
      if (now > gained) gained = now;
    }
    if (left > 0.01 && gained >= left * 0.9) {
      return { tone: "note", line: "One account of this mint went to zero and another gained almost all of it. That is the shape of a sweep. It does not name who." };
    }
  }
  return null;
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
    logMessages?: string[];
    preBalances?: number[];
    postBalances?: number[];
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
      moves: [],
      steps: [],
      logs: [],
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
  if (!tx.meta?.err) {
    const fund = bearerFundFlag(flows);
    if (fund) flags.push(fund);
    const swept = sweepFlag(tx.meta?.preTokenBalances, tx.meta?.postTokenBalances);
    if (swept) flags.push(swept);
  }
  const engine = engineFlag(keys, tx.meta?.preBalances, tx.meta?.postBalances);
  if (engine) flags.push(engine);
  const moves = solMoves(keys, tx.meta?.preBalances, tx.meta?.postBalances, Number(tx.meta?.fee || 0));
  const nested = (tx.meta?.innerInstructions ?? []).flatMap((group) => group.instructions ?? []);
  const steps = readSteps([...(tx.transaction?.message?.instructions ?? []), ...nested]);
  const logs = (tx.meta?.logMessages ?? []).slice(0, 8).map((row) => row.replace(/^Program log: /, ""));
  if (!flags.length) {
    const told = moves.slice(0, 4).map((move) => {
      const who = `${move.address.slice(0, 4)}…${move.address.slice(-4)}`;
      return `${Math.abs(move.sol).toFixed(4)} SOL ${move.sol < 0 ? "left" : "landed on"} ${who}`;
    });
    flags.push({
      tone: "note",
      line: told.length
        ? `${told.join(". ")}. The network fee is separate. This names the move. It does not name a person.`
        : "No token balance changed, and no SOL moved past the signature fee. Open an account below if the trail continues.",
    });
  }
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
    moves: moves.slice(0, 12),
    steps,
    logs,
    line: "This read stays in Senda. It does not name a person, and it does not recover funds.",
  };
}

async function hopsFor(rpc: Rpc, owner: string, skip: string): Promise<ShieldHop[]> {
  if (owner.length < 32) return [];
  const rows = (await rpc("getSignaturesForAddress", [owner, { limit: 12 }])) as Array<{ signature?: string; blockTime?: number | null; err?: unknown }> | null;
  return (rows ?? [])
    .filter((row) => row.signature && row.signature !== skip)
    .slice(0, 10)
    .map((row) => ({ signature: String(row.signature), time: row.blockTime ?? null, err: Boolean(row.err) }));
}

/** Open a case from a signature or a wallet. The chain is the source. */
export async function openCase(text: string): Promise<ShieldCase> {
  const { rpc } = await import("@/lib/phantom");
  const id = cleanCaseId(text);
  const kind = caseKind(id);
  if (!kind) throw new Error("Paste a signature or a Solana address.");
  if (kind === "signature") {
    const tx = (await rpc("getTransaction", [id, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }])) as Parameters<typeof readSignature>[1];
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
  const hops = rows.slice(0, 12).map((row) => ({ signature: String(row.signature || ""), time: row.blockTime ?? null, err: Boolean(row.err) })).filter((row) => row.signature);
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
    moves: [],
    steps: [],
    logs: [],
    line: "This is a wallet's recent trail. It does not say who owns it, and it does not recover what left.",
  };
}
