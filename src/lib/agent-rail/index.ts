/** Agent rail. Payments, a trade rank, a wallet that signs, and a live verify. */

export { exactRequirement, SOLANA_DEVNET, SOLANA_MAINNET, USDC_MAINNET, X402_VERSION } from "./payments.ts";
export type { ExactRequirement, PaymentRequired } from "./payments.ts";
export { SOLANA_EXACT_NETWORK, asSettlement, loadSettlements, matchExact, payeeAccount, proveExact, saveSettlement } from "./settle.ts";
export type { ExactProof, Settlement } from "./settle.ts";
export { capCheck, tradeCheck } from "./trade.ts";
export { walletCheck } from "./wallet.ts";
export { scoreAgent } from "./verify.ts";
export type { AgentCheck, AgentVerify, VerifyFacts } from "./verify.ts";
export { appendAudit, auditPublicKey, checkpointDue, entryHash, loadAudit, signCheckpoint, verifyCheckpoint } from "./audit.ts";
export type { AuditCheckpoint, AuditEntry } from "./audit.ts";
export { SCHEMA, GENESIS, atomsFromUsd, readBill, verifyChain, writeBill } from "./v1.ts";
export type { BillV1, ChainRow } from "./v1.ts";
export { acceptBill, billBody, prepareBill } from "./sdk.ts";
export type { AgentKind } from "./sdk.ts";
