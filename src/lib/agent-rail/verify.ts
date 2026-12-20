/** Live verification for one agent. A built ticket is declared. It is not a pass. */

import { exactRequirement } from "./payments.ts";
import { capCheck, tradeCheck } from "./trade.ts";
import { walletCheck } from "./wallet.ts";

export type AgentCheck = {
  id: "wallet" | "cap" | "book" | "trade" | "settlement" | "ticket";
  kind: "live" | "declared";
  pass: boolean;
  line: string;
};

export type AgentVerify = {
  schema: "senda.agent.verify.v1";
  agent: string;
  at: string;
  wallet: string;
  livePassed: number;
  liveTotal: number;
  checks: AgentCheck[];
  share: string;
};

export type VerifyFacts = {
  name: string;
  maxUsd: number;
  cap: number;
  wallet: string;
  book: string | null;
  trade: string | null;
  settlement: { transaction: string; amount: string } | null;
};

export function scoreAgent(facts: VerifyFacts, at = new Date().toISOString()): AgentVerify {
  const wallet = walletCheck(facts.wallet);
  const cap = capCheck(facts.maxUsd, facts.cap);
  const book = {
    pass: Boolean(facts.book),
    line: facts.book || "Pacifica and Phoenix were both asked. Neither book answered.",
  };
  const trade = tradeCheck(facts.trade);
  const settled = facts.settlement;
  const ticket = facts.wallet.trim().length >= 32
    ? exactRequirement({ payTo: facts.wallet, usd: 1, description: "Agent live check", url: "/agents" })
    : { error: "No wallet." };
  const ticketPass = !("error" in ticket);
  const checks: AgentCheck[] = [
    { id: "wallet", kind: "live", pass: wallet.pass, line: wallet.line },
    { id: "cap", kind: "live", pass: cap.pass, line: cap.line },
    { id: "book", kind: "live", pass: book.pass, line: book.line },
    { id: "trade", kind: "live", pass: trade.pass, line: trade.line },
    {
      id: "settlement",
      kind: "live",
      pass: Boolean(settled),
      line: settled
        ? `Settled ${settled.transaction.slice(0, 8)}. $${(Number(settled.amount) / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} USDC. The receipt is the payment.`
        : "No settlement. A built ticket is not a payment.",
    },
    {
      id: "ticket",
      kind: "declared",
      pass: ticketPass,
      line: ticketPass ? "An exact ticket for $1 builds. Declared only." : `No ticket. ${"error" in ticket ? ticket.error : "The requirement did not build."}`,
    },
  ];
  const live = checks.filter((row) => row.kind === "live");
  const livePassed = live.filter((row) => row.pass).length;
  const share = [
    `${facts.name}: ${livePassed} of ${live.length} live checks passed.`,
    ...checks.map((row) => `${row.pass ? "Pass" : "Fail"} — ${row.kind} — ${row.line}`),
    "A directory listing is not a pass. This run is on this phone, against the wallet and the books connected now.",
  ].join("\n");
  return {
    schema: "senda.agent.verify.v1",
    agent: facts.name,
    at,
    wallet: facts.wallet,
    livePassed,
    liveTotal: live.length,
    checks,
    share,
  };
}
