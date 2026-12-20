import { createServerFn } from "@tanstack/react-start";

const DOOR = "http://127.0.0.1:8766";

async function read(path: string): Promise<unknown | null> {
  try {
    const response = await fetch(`${DOOR}${path}`, { signal: AbortSignal.timeout(900) });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

/** The local clock. Down means the phone is not inventing a sample. */
export const clockDoor = createServerFn({ method: "GET" }).handler(async () => {
  const health = await read("/health");
  if (!health || typeof health !== "object") {
    return { up: false as const, signs: false as const };
  }
  const bars = await read("/candles?symbol=SOL");
  return {
    up: true as const,
    health,
    bars: bars && typeof bars === "object" && Array.isArray((bars as { bars?: unknown }).bars) ? (bars as { bars: unknown[] }).bars.slice(-8) : [],
  };
});
