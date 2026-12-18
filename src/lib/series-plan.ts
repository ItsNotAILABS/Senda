/** A closed series of tickets from one funded note. No mint, no curve, no stored total. */

export const SERIES_CAP = 8;

export function planSeries(heldCents: number, eachCents: number, count: number): { eachCents: number; count: number; totalCents: number } | { error: string } {
  if (!Number.isInteger(count) || count < 1 || count > SERIES_CAP) return { error: "A series is 1 to 8 tickets. One transaction has to carry all of them." };
  if (!Number.isInteger(eachCents) || eachCents < 50 || eachCents > 500_000) return { error: "A ticket is $0.50 to $5,000." };
  const totalCents = eachCents * count;
  if (totalCents >= heldCents) return { error: "The note has to keep something. The series cannot be the whole balance." };
  return { eachCents, count, totalCents };
}
