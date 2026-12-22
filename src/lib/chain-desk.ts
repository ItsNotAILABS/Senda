/** The agents' computer. It reads mainnet. It does not sign, and it is not a product. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { chainKind, parseAccount, parseTx, type AccountTape, type TxTape } from "@/lib/chain-machine";
import { askNode } from "@/lib/solana-nodes";

const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_22 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

function chainMiss(error: unknown): Error {
  const msg = error instanceof Error ? error.message : "";
  if (!msg || /ENOENT|EACCES|EPERM|EROFS|\/workspace|mkdir |https?:|fetch failed|timeout|aborted|did not answer|too many requests|rate limit|429/i.test(msg) || msg.length > 180) {
    return new Error("The chain did not answer.");
  }
  return new Error(msg);
}

function tokenRows(result: unknown): unknown[] {
  const value = (result as { value?: unknown[] } | null)?.value;
  return Array.isArray(value) ? value : [];
}

async function loadAccount(address: string): Promise<AccountTape> {
  let bal: { result: unknown; via: string };
  try {
    bal = await askNode("getBalance", [address]);
  } catch (error) {
    throw chainMiss(error);
  }
  const [spl, ext, sigs] = await Promise.all([
    askNode("getTokenAccountsByOwner", [address, { programId: TOKEN }, { encoding: "jsonParsed" }]).catch(() => null),
    askNode("getTokenAccountsByOwner", [address, { programId: TOKEN_22 }, { encoding: "jsonParsed" }]).catch(() => null),
    askNode("getSignaturesForAddress", [address, { limit: 12 }]).catch(() => null),
  ]);
  return parseAccount(
    address,
    bal.result,
    { value: [...tokenRows(spl?.result), ...tokenRows(ext?.result)] },
    sigs?.result ?? [],
    bal.via,
    spl !== null || ext !== null,
  );
}

async function loadTx(signature: string): Promise<TxTape> {
  try {
    const row = await askNode("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2 }]);
    return parseTx(signature, row.result, row.via);
  } catch (error) {
    throw chainMiss(error);
  }
}

export const openChain = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ q: z.string().trim().min(32).max(100) }).parse(input))
  .handler(async ({ data }): Promise<{ kind: "account"; tape: AccountTape } | { kind: "tx"; tape: TxTape }> => {
    const kind = chainKind(data.q);
    if (kind === "tx") return { kind: "tx", tape: await loadTx(data.q) };
    if (kind === "account") return { kind: "account", tape: await loadAccount(data.q) };
    throw new Error("That is not a Solana address or a signature. Nothing was signed.");
  });
