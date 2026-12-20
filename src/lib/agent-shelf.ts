/** Conversations live with the agent that had them. Chat with a person is not this book. */

const KEY = "senda.agent.shelf.v1";
const OLD = "senda.agent.threads.v1";

type Row = { id: string; title: string; msgs: unknown[] };
type Box = Record<string, Row[]>;

function read(): Box {
  if (typeof window === "undefined") return {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "") as Box;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  } catch {
    /* fall through to the old book */
  }
  try {
    const old = JSON.parse(window.localStorage.getItem(OLD) || "[]") as Row[];
    if (Array.isArray(old) && old.length) {
      const box: Box = { desk: old.slice(0, 20) };
      window.localStorage.setItem(KEY, JSON.stringify(box));
      return box;
    }
  } catch {
    /* empty shelf */
  }
  return {};
}

export function loadShelf<T>(agentId: string): T[] {
  const rows = read()[agentId];
  return Array.isArray(rows) ? (rows.slice(0, 20) as T[]) : [];
}

export function saveShelf(agentId: string, rows: unknown[]): void {
  const box = read();
  box[agentId] = (rows as Row[]).slice(0, 20);
  window.localStorage.setItem(KEY, JSON.stringify(box));
}
