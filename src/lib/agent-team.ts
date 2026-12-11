/** Supervisor picks the seats. Each seat is its own Grok call. Nobody here can sign. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const MODEL = "grok-4.5";

const SEATS = ["floor", "trade", "harness", "play", "forge"] as const;
type Seat = (typeof SEATS)[number];

const JOB: Record<Seat, string> = {
  floor: "You are Floor on a Solana desk. Talk only about which names are cheap or rich versus the mark, using the facts. If a name is not in the facts, say it is not on the book. You do not sign and you do not invent a price.",
  trade: "You are Trade. Name the last price and the size the person wrote, only from the facts. You do not sign, you do not invent a fill, and you do not invent a price that is not in the facts.",
  harness: "You are Harness. State the cap from the facts. A queue can sit under the cap. You do not spend and you do not sign.",
  play: "You are Playbook. Repeat the person's sentence as the job. You do not turn it into a fill and you do not invent a pool.",
  forge: "You are Forge. This stays a note until they open the desk. You do not deploy, you do not get a key, and you do not invent a program id.",
};

function isSeat(value: string): value is Seat {
  return (SEATS as readonly string[]).includes(value);
}

function localRoute(text: string): Seat[] {
  const t = text.toLowerCase();
  const hits: Seat[] = [];
  if (/\b(buy|sell|long|short|trade|swap)\b/.test(t)) hits.push("trade");
  if (/\b(cap|promise|sign|queue|grant)\b/.test(t)) hits.push("harness");
  if (/\b(cheap|rich|book|watch|strategy)\b/.test(t)) hits.push("floor");
  if (/\b(build|forge|make|agent)\b/.test(t)) hits.push("forge");
  if (/\b(play|pool|sentence)\b/.test(t)) hits.push("play");
  if (!hits.length) hits.push("floor", "harness");
  return hits.slice(0, 3);
}

async function grok(apiKey: string, system: string, user: string, tokens: number): Promise<string> {
  const res = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    signal: AbortSignal.timeout(18_000),
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: tokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error("The model did not answer.");
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return (body.choices?.[0]?.message?.content || "").trim();
}

export const askTeam = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      text: z.string().min(1).max(600),
      seat: z.enum(["team", ...SEATS]),
      facts: z.string().max(2000),
    }).parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: true; model: string; lines: { seat: Seat; text: string }[] } | { ok: false; error: string }> => {
    const apiKey = process.env.XAI_API_KEY;
    if (!apiKey) return { ok: false, error: "The model key is not on this host." };
    let seats: Seat[] = data.seat === "team" ? [] : [data.seat];
    try {
      if (!seats.length) {
        const picked = await grok(
          apiKey,
          "You route one message to a trading desk. Reply with JSON only: {\"seats\":[\"floor\"]}. Allowed seats: floor, trade, harness, play, forge. At most 3. floor reads the book. trade is a buy, a sell, or a named market. harness is the cap or a signature. play is a sentence. forge is building an agent.",
          data.text,
          60,
        );
        const json = picked.slice(picked.indexOf("{"), picked.lastIndexOf("}") + 1);
        const parsed = JSON.parse(json) as { seats?: unknown };
        seats = Array.isArray(parsed.seats) ? parsed.seats.filter((seat): seat is Seat => typeof seat === "string" && isSeat(seat)).slice(0, 3) : [];
      }
    } catch {
      seats = [];
    }
    if (!seats.length) seats = localRoute(data.text);
    try {
      const lines = (await Promise.all(seats.map(async (seat) => {
        const text = await grok(
          apiKey,
          JOB[seat],
          `Facts:\n${data.facts || "No live book was attached."}\n\nPerson: ${data.text}\n\nAnswer in under 70 words. Plain sentences. No markdown.`,
          180,
        );
        return text ? { seat, text } : null;
      }))).filter((line): line is { seat: Seat; text: string } => Boolean(line));
      if (!lines.length) return { ok: false, error: "The model returned nothing." };
      return { ok: true, model: MODEL, lines };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "The model did not answer." };
    }
  });
