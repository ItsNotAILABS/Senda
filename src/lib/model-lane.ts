/** Which model answers on this phone. Senda's models are priced. A key you paste never leaves except on the call you send. */

const KEY = "senda.model.v1";
const TAB = "senda.model.tab.v1";

export const SENDA_MODELS = [
  { id: "grok-4.3", name: "Brief", usd: 0.01, line: "A short answer. You still sign." },
  { id: "grok-4.20-0309-non-reasoning", name: "Fast", usd: 0.01, line: "No long think. You still sign." },
  { id: "grok-4.5", name: "Desk", usd: 0.02, line: "Talks, reads the book, and can queue. You still sign." },
  { id: "grok-4.20-0309-reasoning", name: "Reason", usd: 0.04, line: "Thinks before it answers. You still sign." },
  { id: "grok-4.6", name: "Pro", usd: 0.05, line: "A longer read of the same desk. You still sign." },
  { id: "grok-4.7", name: "Floor", usd: 0.08, line: "The deepest model Senda offers. You still sign." },
] as const;

export const LOCAL_MODELS = [
  { id: "smol-135", name: "Smol 135M", repo: "HuggingFaceTB/SmolLM2-135M-Instruct", fit: "phone", line: "The smallest. Fine for a phone. Weak at the desk." },
  { id: "smol-360", name: "Smol 360M", repo: "HuggingFaceTB/SmolLM2-360M-Instruct", fit: "phone", line: "A step up from 135M. Still the light option." },
  { id: "qwen-0.5", name: "Qwen 0.5B", repo: "onnx-community/Qwen2.5-0.5B-Instruct", fit: "phone", line: "The small Qwen. This is the one to use on a phone." },
  { id: "qwen-1.5", name: "Qwen 1.5B", repo: "onnx-community/Qwen2.5-1.5B-Instruct", fit: "computer", line: "The stronger Qwen. Download it on a computer." },
  { id: "llama-1b", name: "Llama 3.2 1B", repo: "onnx-community/Llama-3.2-1B-Instruct", fit: "computer", line: "Meta's small instruct model. Download it on a computer." },
  { id: "qwen-coder", name: "Qwen Coder 0.5B", repo: "onnx-community/Qwen2.5-Coder-0.5B-Instruct", fit: "phone", line: "Qwen trained to write. The desk brief is loaded before it speaks." },
  { id: "qwen3", name: "Qwen3 0.6B", repo: "onnx-community/Qwen3-0.6B-ONNX", fit: "phone", line: "A newer Qwen. The desk brief is loaded before it speaks." },
  { id: "smol-1.7", name: "Smol 1.7B", repo: "HuggingFaceTB/SmolLM2-1.7B-Instruct", fit: "computer", line: "The large Smol. Download it on a computer. The desk brief is loaded first." },
  { id: "gemma-270", name: "Gemma 270M", repo: "onnx-community/gemma-3-270m-it-ONNX", fit: "phone", line: "Google's small Gemma. The desk brief is loaded before it speaks." },
  { id: "gemma-1b", name: "Gemma 1B", repo: "onnx-community/gemma-3-1b-it-ONNX", fit: "computer", line: "A larger Gemma. Download it on a computer." },
  { id: "llama-3b", name: "Llama 3.2 3B", repo: "onnx-community/Llama-3.2-3B-Instruct-ONNX", fit: "computer", line: "The 3B Llama. Download it on a computer. The desk brief is loaded first." },
] as const;

export type LocalModelId = (typeof LOCAL_MODELS)[number]["id"];

export type SendaModelId = (typeof SENDA_MODELS)[number]["id"];

export type ModelLane =
  | { provider: "senda"; model: SendaModelId }
  | { provider: "own"; base: string; model: string; key: string; private: boolean }
  | { provider: "local"; model: LocalModelId };

type Tab = { turns: number; owed: number; settled: number; credit: number };

const PAID = "senda.model.paid.v1";

function emptyTab(): Tab {
  return { turns: 0, owed: 0, settled: 0, credit: 0 };
}

export function sendaModel(id: string) {
  return SENDA_MODELS.find((row) => row.id === id) ?? SENDA_MODELS[0];
}

export function modelLabel(lane: ModelLane): string {
  if (lane.provider === "local") {
    const row = LOCAL_MODELS.find((item) => item.id === lane.model);
    return row ? `Local · ${row.name}` : "Local model";
  }
  if (lane.provider === "own") return lane.model ? `Yours · ${lane.model}` : "Your model";
  const row = sendaModel(lane.model);
  return `Senda · ${row.name}`;
}

export function readModel(): ModelLane {
  if (typeof window === "undefined") return { provider: "senda", model: "grok-4.5" };
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) || "") as Partial<ModelLane>;
    if (raw.provider === "local" && typeof raw.model === "string" && LOCAL_MODELS.some((row) => row.id === raw.model)) {
      return { provider: "local", model: raw.model as LocalModelId };
    }
    if (raw.provider === "own" && typeof raw.base === "string" && typeof raw.model === "string") {
      return { provider: "own", base: raw.base, model: raw.model, key: typeof raw.key === "string" ? raw.key : "", private: raw.private !== false };
    }
    if (raw.provider === "senda" && typeof raw.model === "string" && SENDA_MODELS.some((row) => row.id === raw.model)) {
      return { provider: "senda", model: raw.model as SendaModelId };
    }
  } catch {
    /* first run */
  }
  return { provider: "senda", model: "grok-4.5" };
}

export function writeModel(lane: ModelLane) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(lane));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event("senda-model"));
}

function readTab(): Tab {
  if (typeof window === "undefined") return emptyTab();
  try {
    const raw = JSON.parse(window.localStorage.getItem(TAB) || "") as Partial<Tab>;
    return {
      turns: Number(raw.turns) || 0,
      owed: Number(raw.owed) || 0,
      settled: Number(raw.settled) || 0,
      credit: Number(raw.credit) || 0,
    };
  } catch {
    return emptyTab();
  }
}

function writeTab(tab: Tab) {
  try {
    window.localStorage.setItem(TAB, JSON.stringify(tab));
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event("senda-model"));
}

/** A finished Senda-model turn. Credit on this phone is spent before anything is owed. Your own key is not added. */
export function noteModelTurn(model: string, usd: number) {
  if (!(usd > 0)) return;
  const tab = readTab();
  const take = Math.min(tab.credit, usd);
  const credit = Math.round((tab.credit - take) * 100) / 100;
  const owed = Math.round((tab.owed + (usd - take)) * 100) / 100;
  writeTab({ turns: tab.turns + 1, owed, settled: tab.settled, credit });
  void model;
}

export function modelTab(): Tab {
  return readTab();
}

export function markModelSettled(usd: number) {
  const tab = readTab();
  const paid = Math.min(tab.owed, Math.max(0, usd));
  writeTab({
    turns: tab.turns,
    owed: Math.round((tab.owed - paid) * 100) / 100,
    settled: Math.round((tab.settled + paid) * 100) / 100,
    credit: tab.credit,
  });
}

/** Stripe already took the card. This phone keeps the credit. The same receipt is applied once. */
export function addModelCredit(usd: number, session: string): boolean {
  if (!(usd > 0) || !session) return false;
  let seen: string[] = [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(PAID) || "[]") as unknown;
    if (Array.isArray(raw)) seen = raw.filter((row) => typeof row === "string");
  } catch {
    seen = [];
  }
  if (seen.includes(session)) return false;
  seen.unshift(session);
  try {
    window.localStorage.setItem(PAID, JSON.stringify(seen.slice(0, 40)));
  } catch {
    return false;
  }
  const tab = readTab();
  writeTab({ ...tab, credit: Math.round((tab.credit + usd) * 100) / 100 });
  return true;
}
