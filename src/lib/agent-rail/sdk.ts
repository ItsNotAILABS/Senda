/** One bill, for an agent on this desk and for an agent that is not. Neither holds the key. */

import { appendAudit } from "@/lib/agent-rail/audit";
import { exactRequirement, type PaymentRequired } from "@/lib/agent-rail/payments";
import { proveExact, type Settlement } from "@/lib/agent-rail/settle";
import { capCheck } from "@/lib/agent-rail/trade";

export type AgentKind = "platform" | "third-party";

export function billBody(input: {
  kind: AgentKind;
  agent: string;
  payTo: string;
  amount: string;
  resource: string;
  transaction?: string;
}): string {
  return ["SENDA-BILL-1", input.kind, input.agent, input.payTo, input.amount, input.resource, input.transaction || ""].join("\n");
}

export function prepareBill(input: {
  kind: AgentKind;
  agent: string;
  payTo: string;
  usd: number;
  resource: string;
  maxUsd: number;
  cap: number;
}): { ok: true; requirement: PaymentRequired; body: string } | { ok: false; line: string } {
  const capRow = capCheck(input.maxUsd, input.cap);
  if (!capRow.pass) return { ok: false, line: capRow.line };
  const requirement = exactRequirement({
    payTo: input.payTo,
    usd: input.usd,
    description: `${input.agent} bill`,
    url: input.resource,
  });
  if ("error" in requirement) return { ok: false, line: requirement.error };
  return {
    ok: true,
    requirement,
    body: billBody({
      kind: input.kind,
      agent: input.agent,
      payTo: input.payTo,
      amount: requirement.accepts[0].amount,
      resource: input.resource,
    }),
  };
}

/** The wallet already signed. This records the bill only when the transfer matches. */
export async function acceptBill(input: {
  kind: AgentKind;
  agent: string;
  payTo: string;
  amount: string;
  resource: string;
  signature: string;
}): Promise<{ ok: true; settlement: Settlement; hash: string } | { ok: false; line: string }> {
  const proof = await proveExact(input.signature, input.payTo, input.amount, input.resource);
  if (!proof.ok) return proof;
  const body = billBody({ ...input, transaction: proof.signature });
  const { entry } = appendAudit(body);
  return { ok: true, settlement: proof.settlement, hash: entry.hash };
}
