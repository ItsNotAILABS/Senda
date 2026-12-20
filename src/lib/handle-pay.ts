/** A handle that already maps to a Solana address. The wallet signs a USDC send to that address. */

import { payUsdc } from "@/lib/solana-pay";

const RPC = "https://solana-rpc.publicnode.com";

export type HandleKind = "x" | "discord" | "telegram" | "name";

export async function resolveHandle(kind: HandleKind, raw: string): Promise<string> {
  const handle = raw.trim().replace(/^@/, "");
  if (handle.length < 2) throw new Error("Enter the handle.");
  const { Connection } = await import("@solana/web3.js");
  const { getTwitterRegistry, resolve } = await import("@bonfida/spl-name-service");
  const connection = new Connection(RPC, "confirmed");
  if (kind === "x") {
    const registry = await getTwitterRegistry(connection, handle);
    const owner = registry.owner?.toBase58?.() ?? "";
    if (owner.length < 32) throw new Error("That X handle has no Solana address.");
    return owner;
  }
  const domain = handle.endsWith(".sol") || handle.endsWith(".sns") ? handle.toLowerCase() : `${handle.toLowerCase()}.sol`;
  try {
    const owner = await resolve(connection, domain);
    const address = typeof owner === "string" ? owner : owner.toBase58();
    if (address.length < 32) throw new Error("No address.");
    return address;
  } catch (error) {
    if (kind === "name") throw new Error(error instanceof Error ? error.message : "That name has no Solana address.");
    try {
      const registry = await getTwitterRegistry(connection, handle);
      const owner = registry.owner?.toBase58?.() ?? "";
      if (owner.length < 32) throw new Error("No address.");
      return owner;
    } catch {
      throw new Error(`No Solana address for that ${kind} handle.`);
    }
  }
}

export async function payHandle(input: { owner: string; kind: HandleKind; handle: string; usd: number }): Promise<{ signature: string; to: string }> {
  const to = await resolveHandle(input.kind, input.handle);
  const done = await payUsdc({
    owner: input.owner,
    to,
    usd: input.usd,
    memo: `${input.kind}:${input.handle.replace(/^@/, "").slice(0, 24)}`,
  });
  return { signature: done.signature, to };
}
