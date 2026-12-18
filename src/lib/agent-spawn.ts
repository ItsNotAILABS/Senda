/** Detect when someone is asking for a new agent, instead of giving an order to the one that's open. */

export type SpawnAsk = { name: string; purpose: string };

function named(rest: string): SpawnAsk | null {
  let body = rest.trim();
  if (!body) return null;
  let name = "";
  const called = body.match(/^(?:named|called)\s+([A-Za-z0-9][A-Za-z0-9 _-]{0,32}?)\s+(?:that|to|which|for)\s+([\s\S]+)$/i);
  if (called) {
    name = called[1].trim();
    body = called[2].trim();
  } else {
    body = body.replace(/^(?:that|to|which|for)\s+/i, "").trim();
  }
  if (!body) return null;
  if (!name) name = body.split(/[.\n]/)[0].trim().slice(0, 28);
  return { name: name || "Agent", purpose: body.slice(0, 2000) };
}

export function parseSpawn(text: string): SpawnAsk | null {
  const raw = text.trim();
  const head = raw.match(/^(?:please\s+)?(?:make|create|spawn|build|hire|spin\s+up|stand\s+up)(?:\s+me)?(?:\s+(?:an?|another))?\s+(?:sub[- ]?)?agents?\b[:\s,-]*(.*)$/i);
  if (head) return named(head[1] || "");
  const need = raw.match(/^(?:i\s+)?(?:need|want)(?:\s+you\s+to\s+make)?(?:\s+(?:an?|another))?\s+(?:sub[- ]?)?agents?\s+(?:that|to|which|for)\s+([\s\S]+)$/i);
  if (need) return named(need[1] || "");
  return null;
}
