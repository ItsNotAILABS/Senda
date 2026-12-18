/** One signature, one link. The next thing is a different signature. */

import { chainRpc, connectPhantom, signAndBroadcast } from "@/lib/phantom";
import { storeMemo, type StoreKind, type StoreRecord } from "@/lib/store-link";

const KEY = "senda.store.links";

export type MadeLink = { signature: string; title: string; kind: StoreKind; usd: number; at: number };

export function linksMade(): MadeLink[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY) || "[]") as MadeLink[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function storeHref(signature: string): string {
  return `${window.location.origin}/s/${signature}`;
}

export async function openStore(store: StoreRecord): Promise<string> {
  const memo = storeMemo(store);
  const who = await connectPhantom();
  const { PublicKey, Transaction, TransactionInstruction } = await import("@solana/web3.js");
  const block = (await chainRpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } };
  if (!block.value?.blockhash) throw new Error("No blockhash. Nothing was signed.");
  const tx = new Transaction();
  tx.feePayer = new PublicKey(who);
  tx.recentBlockhash = block.value.blockhash;
  tx.add(new TransactionInstruction({
    programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
    keys: [{ pubkey: new PublicKey(who), isSigner: true, isWritable: false }],
    data: new TextEncoder().encode(memo),
  }));
  const signature = await signAndBroadcast(tx, "Store");
  const row: MadeLink = {
    signature,
    title: store.name,
    kind: store.lines[0]?.kind || "product",
    usd: store.lines[0]?.usd || 0,
    at: Date.now(),
  };
  const next = [row, ...linksMade().filter((item) => item.signature !== signature)].slice(0, 40);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  return signature;
}
