import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";

export const Route = createFileRoute("/legal")({
  component: LegalPage,
});

function LegalPage() {
  return (
    <AppShell>
      <main className="mx-auto max-w-2xl px-4 py-8">
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Privacy</p>
        <h1 className="mt-2 text-4xl">What Senda keeps</h1>
        <p className="mt-3 text-sm text-muted">
          Senda is a money desk on Solana. The wallet you connect is the account. This page is what stays in that wallet, what stays on this device, and what the chain records.
        </p>
        <section className="mt-6 space-y-4 text-sm text-muted">
          <p>
            <span className="text-fg">The key. </span>
            Phantom, Solflare, or Backpack holds the secret. Connect gives Senda the public key. A swap, a payment, a sell, and an agent spend are transactions the wallet signs. The desk builds the transaction and simulates it first. If the simulation fails, the wallet is not asked.
          </p>
          <p>
            <span className="text-fg">This device. </span>
            Cash, notes, the send cap, the vault wrap, and agent logs live in this browser. Send, a shop charge, and a premium move that ledger. Clearing the site clears it. It stays on this device.
          </p>
          <p>
            <span className="text-fg">The chain. </span>
            A signed swap or a USDC transfer is a Solana transaction. The signature, the mints, and the amounts are on the chain. That record is public.
          </p>
          <p>
            <span className="text-fg">Private rails. </span>
            A SENDAPrivate bearer is a key that lives in the code. The server does not receive it. A blinded note is issued so the book stores a spent serial hash, the denomination, and the counts. It does not store a wallet, a payer, or a receiver. The transfer that funded the pool is still on the chain.
          </p>
          <p>
            <span className="text-fg">Cards. </span>
            A one-time number is shown once. The account keeps the last four digits and the cap.
          </p>
          <p>
            <span className="text-fg">The route. </span>
            Jupiter, DFlow, and Raydium quote the same pair. You sign the quote that pays more. Senda is the desk. The pool is the other side.
          </p>
          <p>
            <span className="text-fg">The session. </span>
            Sign-in keeps this browser’s session. The wallet works without it.
          </p>
          <p>
            <span className="text-fg">The line. </span>
            Senda is software. The wallet is the account.
          </p>
        </section>
        <Link to="/more" className="mt-8 inline-flex text-sm text-accent">
          Back to account
        </Link>
      </main>
    </AppShell>
  );
}
