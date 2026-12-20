/** Auto research while Agents is open. It does not run after the tab is closed, and it does not sign. */

const KEY = "senda.research.daemon.v1";

export type ResearchDaemon = {
  on: boolean;
  everyMin: number;
  lastAt: number;
  lastSymbol: string;
};

const QUIET: ResearchDaemon = { on: false, everyMin: 15, lastAt: 0, lastSymbol: "" };

export function readDaemon(): ResearchDaemon {
  if (typeof window === "undefined") return QUIET;
  try {
    const row = JSON.parse(window.localStorage.getItem(KEY) || "") as Partial<ResearchDaemon>;
    const every = Number(row.everyMin);
    return {
      on: row.on === true,
      everyMin: every === 15 || every === 30 || every === 60 ? every : 15,
      lastAt: Number(row.lastAt) || 0,
      lastSymbol: typeof row.lastSymbol === "string" ? row.lastSymbol : "",
    };
  } catch {
    return QUIET;
  }
}

export function writeDaemon(next: ResearchDaemon): ResearchDaemon {
  const saved = {
    on: next.on,
    everyMin: next.everyMin === 30 || next.everyMin === 60 ? next.everyMin : 15,
    lastAt: next.lastAt,
    lastSymbol: next.lastSymbol.slice(0, 16),
  };
  window.localStorage.setItem(KEY, JSON.stringify(saved));
  return saved;
}
