/** Fresh answers are served as-is. A stale answer is served at once and refreshed behind it. A failed refresh keeps the last good body. */

type Entry = { at: number; body: unknown; job?: Promise<unknown> };

const mem = new Map<string, Entry>();

export async function remember<T>(key: string, freshMs: number, staleMs: number, load: () => Promise<T>): Promise<T> {
  const hit = mem.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < freshMs) return hit.body as T;
  if (hit && age < staleMs) {
    if (!hit.job) {
      hit.job = load()
        .then((body) => {
          mem.set(key, { at: Date.now(), body });
          return body;
        })
        .catch(() => hit.body)
        .finally(() => {
          const cur = mem.get(key);
          if (cur) cur.job = undefined;
        });
    }
    return hit.body as T;
  }
  if (hit?.job) return hit.job as Promise<T>;
  const job = load()
    .then((body) => {
      mem.set(key, { at: Date.now(), body });
      return body;
    })
    .catch((error: unknown) => {
      if (hit) return hit.body as T;
      throw error;
    });
  mem.set(key, { at: hit?.at || 0, body: hit?.body, job });
  return job as Promise<T>;
}
