import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";

const Body = z.object({
  text: z.string().trim().min(2).max(2000),
  shot: z.string().max(180_000).optional(),
  wallet: z.string().max(16).optional(),
});

async function answer(text: string, shot?: string): Promise<string> {
  const apiKey = process.env.XAI_API_KEY;
  const fallback = "Saved. I can read the note on this desk. I do not move money from a note.";
  if (!apiKey) return fallback;
  const content: Array<{ type: string; text?: string; image_url?: { url: string } }> = [
    {
      type: "text",
      text: `You are Senda, replying to one user note. Two or three short sentences. No headers. Do not promise a fix you cannot see. Do not ask them to paste a seed. If they sent a picture, say what is actually in it. The note: ${text}`,
    },
  ];
  if (shot && shot.startsWith("data:image/")) content.push({ type: "image_url", image_url: { url: shot } });
  try {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0.3,
        max_tokens: 180,
        messages: [{ role: "user", content }],
      }),
    });
    if (!res.ok) return fallback;
    const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const line = (body.choices?.[0]?.message?.content || "").trim();
    return line || fallback;
  } catch {
    return fallback;
  }
}

export const fileNote = createServerFn({ method: "POST" })
  .validator((input: unknown) => Body.parse(input))
  .handler(async ({ data }) => {
    const id = crypto.randomUUID();
    const shot = data.shot && data.shot.startsWith("data:image/") ? data.shot : "";
    const reply = await answer(data.text, shot);
    const sql = await getSql();
    await sql`
      insert into feedback_note (id, body, shot, reply, wallet)
      values (${id}, ${data.text}, ${shot}, ${reply}, ${data.wallet || ""})
    `;
    return { id, reply };
  });

export const listNotes = createServerFn({ method: "GET" }).handler(async () => {
  const sql = await getSql();
  const rows = await sql<{ id: string; created_at: string | Date; body: string; shot: string; reply: string; wallet: string }>`
    select id, created_at, body, shot, reply, wallet from feedback_note order by created_at desc limit 30
  `;
  return rows.map((row) => ({
    id: row.id,
    at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    body: row.body,
    shot: row.shot || "",
    reply: row.reply,
    wallet: row.wallet || "",
  }));
});
