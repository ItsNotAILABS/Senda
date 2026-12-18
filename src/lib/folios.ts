/** Named portfolios on this phone. A position sits in one portfolio, four names each. */

const KEY = "senda.folios.v1";

export type Folio = { id: string; name: string; mints: string[] };

function read(): Folio[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const item = row as { id?: string; name?: string; mints?: unknown };
      if (!item.id || !item.name || !Array.isArray(item.mints)) return [];
      return [{ id: item.id, name: item.name.slice(0, 24), mints: item.mints.filter((mint): mint is string => typeof mint === "string").slice(0, 4) }];
    });
  } catch {
    return [];
  }
}

function write(rows: Folio[]) {
  localStorage.setItem(KEY, JSON.stringify(rows));
  window.dispatchEvent(new Event("senda-folios"));
}

export function loadFolios(): Folio[] {
  return read();
}

export function makeFolio(name: string): Folio[] {
  const clean = name.trim().slice(0, 24);
  const rows = read();
  if (!clean) return rows;
  rows.push({ id: crypto.randomUUID(), name: clean, mints: [] });
  write(rows);
  return rows;
}

export function placeFolio(id: string, mint: string): { rows: Folio[]; error?: string } {
  const rows = read();
  const folio = rows.find((row) => row.id === id);
  if (!folio) return { rows, error: "That portfolio is gone." };
  if (folio.mints.includes(mint)) return { rows };
  if (folio.mints.length >= 4) return { rows, error: "Four names. Open another portfolio." };
  for (const other of rows) other.mints = other.mints.filter((item) => item !== mint);
  folio.mints.push(mint);
  write(rows);
  return { rows };
}

export function clearFolioMint(id: string, mint: string): Folio[] {
  const rows = read().map((row) => (row.id === id ? { ...row, mints: row.mints.filter((item) => item !== mint) } : row));
  write(rows);
  return rows;
}

export function dropFolio(id: string): Folio[] {
  const rows = read().filter((row) => row.id !== id);
  write(rows);
  return rows;
}
