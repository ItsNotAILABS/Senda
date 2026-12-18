/** Where a move is allowed to execute. The trading ticket does not ask this. */

export type Seat = "user" | "house" | "agent";
export type MoveOrder = "send-sol" | "send-usdc" | "market" | "limit" | "stop" | "twap";

export type MovePlan =
  | { ok: true; signer: "wallet" | "cli" | "agent"; network: "mainnet" | "devnet"; line: string }
  | { ok: false; why: string };

export function planMove(seat: Seat, order: MoveOrder): MovePlan {
  if (seat === "user") {
    return {
      ok: true,
      signer: "wallet",
      network: "mainnet",
      line: "The wallet you connected signs this. Jupiter is asked first. Another builder is asked only when Jupiter cannot build it. The CLI is not asked.",
    };
  }
  if (seat === "agent") {
    if (order === "market") {
      return {
        ok: true,
        signer: "agent",
        network: "mainnet",
        line: "After the grant, the agent key signs one Jupiter buy, inside the cap. That is not the CLI, and this service does not open that key.",
      };
    }
    if (order === "send-sol" || order === "send-usdc") {
      return {
        ok: true,
        signer: "agent",
        network: "devnet",
        line: "An agent send already lives on the agent desk. This service does not open that key a second time.",
      };
    }
    return { ok: false, why: "An agent does not rest a limit, a stop, or a TWAP. Nothing was signed." };
  }
  if (order === "send-sol") {
    return {
      ok: true,
      signer: "cli",
      network: "devnet",
      line: "The house key signs this through the Solana CLI. Devnet SOL, 0.01 to 0.25. Your wallet is not asked.",
    };
  }
  if (order === "send-usdc") {
    return {
      ok: true,
      signer: "cli",
      network: "devnet",
      line: "The house key signs this through the CLI. Devnet USDC, $0.01 to $5, inside the day cap. Mainnet is not asked.",
    };
  }
  return { ok: false, why: "The CLI can send. A market, a limit, a stop, or a TWAP still needs a wallet. Nothing was signed." };
}
