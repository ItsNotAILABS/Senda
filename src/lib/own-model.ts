/** A private model. The key and the prompt go from this browser to the address the person typed. Senda does not see them. */

export async function askOwn(input: {
  base: string;
  model: string;
  key: string;
  text: string;
  history: { role: "user" | "assistant"; text: string }[];
}): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  let endpoint = "";
  try {
    const url = new URL(input.base.trim());
    if (url.protocol !== "https:") return { ok: false, error: "A private model needs an https address." };
    const path = url.pathname.replace(/\/$/, "");
    endpoint = path.endsWith("/chat/completions") ? url.origin + path : `${url.origin}${path || "/v1"}/chat/completions`;
  } catch {
    return { ok: false, error: "That address is not a URL." };
  }
  if (!input.model.trim() || !input.key.trim()) return { ok: false, error: "Name the model and paste the key." };
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(25_000),
      headers: { "content-type": "application/json", authorization: `Bearer ${input.key.trim()}` },
      body: JSON.stringify({
        model: input.model.trim(),
        temperature: 0.4,
        max_tokens: 360,
        messages: [
          { role: "system", content: "You are on Senda, one person's money desk. Short sentences. You do not sign and you do not hold a key. Do not invent a price." },
          ...input.history.slice(-8).map((row) => ({ role: row.role, content: row.text.slice(0, 800) })),
          { role: "user", content: input.text.slice(0, 800) },
        ],
      }),
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "That key was refused. Nothing was sent to Senda." };
    if (!res.ok) return { ok: false, error: "That model did not answer from the browser. The key stayed here." };
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = (body.choices?.[0]?.message?.content || "").trim();
    if (!text) return { ok: false, error: "That model returned nothing." };
    return { ok: true, text };
  } catch {
    return { ok: false, error: "The browser could not reach that model. The key was not sent to Senda." };
  }
}
