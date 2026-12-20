/** A face on the home card. Field and Senda are built in. The rest are uploaded here or posted by an agent. */

export type CardSkin = string;

export type CardFace = { id: string; name: string; src: string; href?: string };

const KEY = "senda.card.skin";
const BOOK = "senda.card.faces";

export function cardSkin(): CardSkin {
  if (typeof window === "undefined") return "field";
  const saved = window.localStorage.getItem(KEY) || "field";
  return saved === "poster" ? "senda" : saved;
}

export function setCardSkin(skin: CardSkin) {
  window.localStorage.setItem(KEY, skin);
  window.dispatchEvent(new Event("senda-card-skin"));
}

export function cardFaces(): CardFace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(BOOK) || "[]") as CardFace[];
    return Array.isArray(raw) ? raw.filter((row) => row && row.id && row.src).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function faceSrc(id: string): string {
  if (id === "senda") return "/skins/senda.jpg";
  return cardFaces().find((row) => row.id === id)?.src || "";
}

export function saveFace(face: CardFace) {
  const next = [face, ...cardFaces().filter((row) => row.id !== face.id)].slice(0, 12);
  window.localStorage.setItem(BOOK, JSON.stringify(next));
  window.dispatchEvent(new Event("senda-card-skin"));
}

export function dropFace(id: string) {
  window.localStorage.setItem(BOOK, JSON.stringify(cardFaces().filter((row) => row.id !== id)));
  if (cardSkin() === id) setCardSkin("field");
  else window.dispatchEvent(new Event("senda-card-skin"));
}
