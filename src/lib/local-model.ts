/** A model that lives on this device. The weights download once, then the turn does not leave. */

import { LOCAL_MODELS, type LocalModelId } from "@/lib/model-lane";
import { DESK_BRIEF } from "@/lib/desk-brief";

type Gen = (messages: { role: string; content: string }[], opts: { max_new_tokens: number; temperature: number }) => Promise<Array<{ generated_text?: unknown }>>;

const ready = new Map<string, Gen>();

function note(line: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("senda-local", { detail: line }));
}

export async function askLocal(id: LocalModelId, text: string): Promise<string> {
  const row = LOCAL_MODELS.find((item) => item.id === id);
  if (!row) throw new Error("That local model is not on the list.");
  let gen = ready.get(id);
  if (!gen) {
    note(typeof navigator !== "undefined" && navigator.onLine === false ? `${row.name} is opening from this device. It does not need the network if the weights are already here.` : `Downloading ${row.name}. ${row.fit === "computer" ? "A computer handles this better." : "This one is sized for a phone. Once it is here, it answers offline."}`);
    const { pipeline, env } = await import("@huggingface/transformers");
    env.useBrowserCache = true;
    const progress_callback = (event: { status?: string; progress?: number; file?: string }) => {
      if (event.status === "progress") note(`${row.name} · ${event.file || "weights"} ${Math.round(event.progress || 0)}%`);
      else if (event.status) note(`${row.name} · ${event.status}`);
    };
    const load = (device: "webgpu" | "wasm") => pipeline("text-generation", row.repo, { dtype: "q4", device, progress_callback });
    let pipe: unknown;
    try {
      pipe = typeof navigator !== "undefined" && "gpu" in navigator ? await load("webgpu") : await load("wasm");
    } catch {
      try {
        pipe = await load("wasm");
      } catch (error) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          throw new Error(`${row.name} is not on this device yet. Connect once to download it. After that it answers with the network off.`);
        }
        throw error;
      }
    }
    gen = pipe as Gen;
    ready.set(id, gen);
    note(`${row.name} is on this device.`);
  }
  const out = await gen(
    [
      { role: "system", content: DESK_BRIEF },
      { role: "user", content: text.slice(0, 700) },
    ],
    { max_new_tokens: 120, temperature: 0.4 },
  );
  const first = out?.[0]?.generated_text;
  if (typeof first === "string") {
    const mark = text.slice(0, 40);
    const cut = mark && first.includes(mark) ? first.slice(first.lastIndexOf(mark) + mark.length) : first;
    return cut.trim().slice(0, 700) || "The local model returned nothing.";
  }
  if (Array.isArray(first)) {
    const last = first[first.length - 1] as { content?: string };
    return (last?.content || "").trim().slice(0, 700) || "The local model returned nothing.";
  }
  return "The local model returned nothing.";
}
