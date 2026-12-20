/** Which move this desk can actually sign. A bridge is not a send. */

export type Mechanic = "same-chain" | "cctp" | "export" | "solver" | "refused";

export type BridgeMove = {
  mechanic: Mechanic;
  signatures: 0 | 1 | 2;
  line: string;
};

const CCTP = new Set(["ethereum", "base"]);
const EXPORT = new Set(["arbitrum"]);
const SOLVER = new Set(["optimism", "polygon", "avalanche"]);

function key(chain: string): string {
  return chain.trim().toLowerCase();
}

/** Solana USDC to Ethereum or Base is Circle. BNB and TRON are not. */
export function bridgeMove(from: string, to: string): BridgeMove {
  const a = key(from);
  const b = key(to);
  if (!a || !b) return { mechanic: "refused", signatures: 0, line: "Name both chains." };
  if (a === b) {
    return { mechanic: "same-chain", signatures: 1, line: `This is a send on ${b}. The USDC is already there. Nothing is burned.` };
  }
  if (a === "tron" || b === "tron") return { mechanic: "refused", signatures: 0, line: "TRON is not a chain this desk signs, and it is not a Circle destination." };
  if (a === "bnb" || b === "bnb") {
    return { mechanic: "refused", signatures: 0, line: "BNB is a same-chain send when the USDC is already there. Circle's burn from Solana does not mint on BNB." };
  }
  if (a === "solana" && CCTP.has(b)) {
    return {
      mechanic: "cctp",
      signatures: 2,
      line: `Phantom burns Solana USDC. Circle attests. A second signature mints native USDC on ${b}. It is not one transaction, and it is not a wrapped token.`,
    };
  }
  if (a === "solana" && EXPORT.has(b)) {
    return {
      mechanic: "export",
      signatures: 1,
      line: "Phantom can burn the Solana USDC. Arbitrum is not in Phantom's network list, so the mint payload is exported. There is no mint button.",
    };
  }
  if (b === "solana" && (CCTP.has(a) || EXPORT.has(a))) {
    return {
      mechanic: "cctp",
      signatures: 2,
      line: `Burn native USDC on ${a}. Circle attests. Native USDC would mint on Solana, not a wrapped token. This desk does not submit that Solana mint, so it will not send the burn either.`,
    };
  }
  if (CCTP.has(a) && (CCTP.has(b) || EXPORT.has(b))) {
    return EXPORT.has(b)
      ? { mechanic: "export", signatures: 0, line: "Arbitrum is exported. Phantom is not asked to mint it." }
      : { mechanic: "cctp", signatures: 2, line: `Burn on ${a}, then mint native USDC on ${b}. Two signatures. Circle attests in between.` };
  }
  if (SOLVER.has(a) || SOLVER.has(b)) {
    return {
      mechanic: "solver",
      signatures: 1,
      line: "A solver quote (LI.FI, or the Relay, deBridge, and Mayan race onto Ethereum). The wallet signs the source. The other chain settles after. A quote more than 5% under the dollars is refused.",
    };
  }
  return { mechanic: "refused", signatures: 0, line: "That pair is not a burn, a mint, or a quote on this desk." };
}
