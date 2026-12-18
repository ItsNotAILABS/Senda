export type CardSkin = "field" | "senda";

const KEY = "senda.card.skin";

export function cardSkin(): CardSkin {
  if (typeof window === "undefined") return "field";
  const saved = window.localStorage.getItem(KEY);
  return saved === "senda" || saved === "poster" ? "senda" : "field";
}

export function setCardSkin(skin: CardSkin) {
  window.localStorage.setItem(KEY, skin);
  window.dispatchEvent(new Event("senda-card-skin"));
}
