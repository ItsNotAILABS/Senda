/** Phone notices. Edit NOTICE_KINDS to change what Senda offers. The inbox stays on this phone. */

export type NoticeKind = "funds" | "price" | "news" | "fill" | "reward";

export type NoticeKindRow = {
  id: NoticeKind;
  title: string;
  line: string;
};

/** The list the ask screen and later editors both read. */
export const NOTICE_KINDS: NoticeKindRow[] = [
  { id: "funds", title: "Money in", line: "A deposit or a send that lands in this wallet." },
  { id: "fill", title: "Fills", line: "A buy or a sell this phone just signed." },
  { id: "price", title: "Prices", line: "A name you watch moves." },
  { id: "news", title: "Desk", line: "A headline worth opening." },
  { id: "reward", title: "Rewards", line: "A yield or a rebate, when one is real." },
];

export type PhoneNotice = {
  id: string;
  kind: NoticeKind;
  title: string;
  body: string;
  at: number;
};

const BOX = "senda.notices.v1";
const ASK = "senda.notice.ask";
const EVENT = "senda-notices";
const ON = "senda.notice.on";

export function noticeOn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(ON) === "1";
  } catch {
    return false;
  }
}

export function setNoticeOn(on: boolean) {
  try {
    localStorage.setItem(ON, on ? "1" : "0");
  } catch {
    /* private mode */
  }
}

export function noticeSupport(): "ok" | "ios-install" | "no" {
  if (typeof window === "undefined" || typeof Notification === "undefined") return "no";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  if (ios && !standalone) return "ios-install";
  return "ok";
}

export function noticePermission(): NotificationPermission | "unsupported" {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

export function noticeAsked(): boolean {
  return true;
}

export function markNoticeAsked() {
  try {
    localStorage.setItem(ASK, "1");
  } catch {
    /* private mode */
  }
}

export function readNotices(): PhoneNotice[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(BOX) || "[]") as PhoneNotice[];
    return Array.isArray(rows) ? rows.filter((row) => row && row.title) : [];
  } catch {
    return [];
  }
}

/** Saves the row and, when the phone allowed it, raises a system notification. */
export function postNotice(input: { kind: NoticeKind; title: string; body: string }) {
  if (typeof window === "undefined") return;
  const row: PhoneNotice = { id: `${Date.now()}`, kind: input.kind, title: input.title, body: input.body, at: Date.now() };
  const next = [row, ...readNotices()].slice(0, 40);
  try {
    localStorage.setItem(BOX, JSON.stringify(next));
  } catch {
    /* quota */
  }
  window.dispatchEvent(new Event(EVENT));
  if (!noticeOn()) return;
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    new Notification(input.title, { body: input.body, icon: "/favicon.svg" });
  } catch {
    /* a locked page can refuse the banner */
  }
}

export function onNotices(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

/** Asks the phone only when Settings turns notices on. Never on launch. */
export async function askNotices(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}
