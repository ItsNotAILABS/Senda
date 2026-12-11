/** One principal. An off-chain pay and a chain cash-out share it. The secret is not a field here. */

export type TicketPay = {
  ticket: string;
  receiver: string;
  cents: number;
  at: number;
  settled: boolean;
};

export function statement(ticket: string, receiver: string, cents: number, at: number): string {
  return `SENDA ticket\n${ticket}\n${receiver}\n${cents}\n${at}`;
}

export function openCents(pays: TicketPay[]): number {
  return pays.filter((row) => !row.settled).reduce((sum, row) => sum + row.cents, 0);
}

export function claimableCents(heldCents: number, pays: TicketPay[]): number {
  return Math.max(0, heldCents - openCents(pays));
}

export function acceptPay(heldCents: number, pays: TicketPay[], next: TicketPay): { pays: TicketPay[] } | { error: string } {
  if (!next.ticket || !next.receiver || next.cents < 1) return { error: "A ticket pay needs the ticket, the receiver, and at least one cent." };
  if (pays.some((row) => row.ticket === next.ticket && row.receiver === next.receiver && row.cents === next.cents && row.at === next.at)) {
    return { error: "That statement was already recorded." };
  }
  const left = claimableCents(heldCents, pays);
  if (next.cents > left) return { error: "That ticket cannot pay this. The principal is already spoken for." };
  return { pays: [...pays, { ...next, settled: false }] };
}
