/** Mixture of experts for a trade read. Genesis and Utility already own the work. This only seats them. It does not sign. */

import { runGenesisResearch } from "./genesis-runtime.mjs";
import { buildUtilityReport, validMint } from "./utility-ai-core.mjs";

const TASKS = ["trade", "risk", "plan", "transfer"];

const SEAT = {
  trade: "sen",
  risk: "kai",
  plan: "nex",
  transfer: null,
};

export function pickExperts(task) {
  return task === "transfer" ? ["utility"] : ["genesis", "utility"];
}

export function seatTrade(input = {}) {
  const task = TASKS.includes(input.task) ? input.task : "trade";
  const experts = pickExperts(task);
  const symbol = String(input.symbol || "MARKET").replace(/[^A-Z0-9_.-]/gi, "").slice(0, 22) || "MARKET";
  let genesis = null;
  if (experts.includes("genesis")) {
    const research = runGenesisResearch({
      characterId: SEAT[task],
      symbol,
      bars: Array.isArray(input.bars) ? input.bars : [],
      source: typeof input.source === "string" && input.source ? input.source : "price-only",
      verifiedAssetIds: [],
    });
    genesis = {
      character: SEAT[task],
      lines: research.lines.slice(0, 4),
      checks: research.checks.slice(0, 3),
      orderSubmitted: false,
    };
  }
  const mint = typeof input.mint === "string" ? input.mint : "";
  const report = task === "transfer" || !validMint(mint)
    ? buildUtilityReport({ task: "transfer", currency: "USDC", amount: null })
    : buildUtilityReport({ task: "market", mint, pools: [], prestock: null });
  const utility = {
    task: report.task,
    headline: report.headline,
    verdict: report.verdict,
    risks: report.risks.slice(0, 2),
  };
  const line = [
    genesis ? `Genesis ${genesis.character}: ${genesis.lines[0] || "No structure yet."}` : "",
    `Utility: ${utility.headline}`,
    "Neither expert signs.",
  ].filter(Boolean).join(" ");
  return { schema: "senda.moe.v1", task, experts, sign: false, orderSubmitted: false, genesis, utility, line };
}
