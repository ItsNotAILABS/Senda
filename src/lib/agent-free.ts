/** Three Brief turns a day when the account has no balance. Desk and above stay paid. */

import { readHost, writeHost } from "@/lib/host-dir";
import { FREE_BRIEF } from "@/lib/desk-books";

const FILE = "agent-free.json";

type Row = { day: string; used: number };

async function book(): Promise<Record<string, Row>> {
  const raw = await readHost(FILE).catch(() => null);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, Row>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** True only for a Brief or Fast turn, and only three times today. */
export async function takeFreeBrief(userId: string, usd: number): Promise<boolean> {
  if (!userId || usd > 0.01) return false;
  const day = new Date().toISOString().slice(0, 10);
  const rows = await book();
  const row = rows[userId];
  const used = row?.day === day ? row.used : 0;
  if (used >= FREE_BRIEF) return false;
  rows[userId] = { day, used: used + 1 };
  await writeHost(FILE, JSON.stringify(rows));
  return true;
}
