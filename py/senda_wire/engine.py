"""Rank a wire the Go puller already fetched. Dead rows stay out. Nothing is invented."""

import json
import re
import sys
import time

DAY = 86_400_000
CAP = 3
KEEP = 36


def rank(rows: list) -> list:
    now = int(time.time() * 1000)
    seen: set[str] = set()
    fresh = []
    undated = []
    for row in rows:
        if not isinstance(row, dict):
            continue
        title = str(row.get("title") or "").strip()
        url = str(row.get("url") or "")
        if len(title) < 8 or not url.startswith("https://"):
            continue
        key = title.lower()
        if key in seen:
            continue
        seen.add(key)
        at = int(row.get("at") or 0)
        if at > now + 3_600_000:
            continue
        if at > 0 and now - at > 3 * DAY:
            continue
        clean = {
            "title": title[:240],
            "source": str(row.get("source") or "Wire")[:40],
            "url": url[:500],
            "desk": row.get("desk") if row.get("desk") in {"crypto", "finance", "ai", "commodities", "names", "macro"} else "crypto",
            "at": at,
            "blurb": str(row.get("blurb") or "")[:180],
            "image": str(row.get("image") or "") if str(row.get("image") or "").startswith("https://") else "",
            "copy": str(row.get("copy") or row.get("blurb") or "")[:1200],
        }
        (fresh if at > 0 else undated).append(clean)
    fresh.sort(key=lambda row: row["at"], reverse=True)
    ordered = fresh + undated
    counts: dict[str, int] = {}
    out = []
    for row in ordered:
        n = counts.get(row["source"], 0)
        if n >= CAP:
            continue
        counts[row["source"]] = n + 1
        out.append(row)
        if len(out) >= KEEP:
            break
    return out


def from_books(books: list) -> list:
    item = re.compile(r"(?is)<(?:item|entry)\b[\s\S]*?</(?:item|entry)>")
    title = re.compile(r"(?is)<title[^>]*>([\s\S]*?)</title>")
    link = re.compile(r"(?is)<link>([\s\S]*?)</link>|<link[^>]+href=[\"']([^\"']+)[\"']")
    desc = re.compile(r"(?is)<description[^>]*>([\s\S]*?)</description>|<summary[^>]*>([\s\S]*?)</summary>")
    encoded = re.compile(r"(?is)<content:encoded[^>]*>([\s\S]*?)</content:encoded>")
    rows = []
    for book in books:
        if not isinstance(book, dict):
            continue
        body = str(book.get("body") or "")
        source = str(book.get("source") or "Wire")
        desk = book.get("desk") if book.get("desk") in {"crypto", "finance", "ai", "commodities", "names", "macro"} else "crypto"
        for block in item.findall(body)[:8]:
            hit = title.search(block)
            if not hit:
                continue
            name = plain_text(hit.group(1))
            found = link.search(block)
            url = ""
            if found:
                url = (found.group(1) or found.group(2) or "").strip()
            copy = ""
            full = encoded.search(block)
            if full:
                copy = plain_text(full.group(1) or "")
            if len(copy) < 40:
                brief = desc.search(block)
                if brief:
                    copy = plain_text(brief.group(1) or brief.group(2) or "")
            if name and url.startswith("https://"):
                rows.append({"title": name, "source": source, "url": url, "desk": desk, "at": 0, "blurb": copy[:180], "image": "", "copy": copy[:12000]})
    return rows


def plain_text(raw: str) -> str:
    text = raw.strip()
    if text.startswith("<![CDATA["):
        text = text[9:]
    if text.endswith("]]>"):
        text = text[:-3]
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    text = text.replace("\u0026amp;", "\u0026")
    text = text.replace("\u0026lt;", "<")
    text = text.replace("\u0026gt;", ">")
    text = text.replace("\u0026quot;", '"')
    text = text.replace("\u0026#39;", "'")
    text = text.replace("\u0026apos;", "'")
    return " ".join(text.split())


def main() -> None:
    try:
        raw = json.load(sys.stdin)
    except json.JSONDecodeError:
        print(json.dumps({"ok": False, "error": "The wire was not JSON."}))
        return
    if not isinstance(raw, dict):
        print(json.dumps({"ok": False, "error": "The wire was not a book."}))
        return
    rows = raw.get("rows")
    if not isinstance(rows, list) and isinstance(raw.get("books"), list):
        rows = from_books(raw["books"])
    if not isinstance(rows, list):
        print(json.dumps({"ok": False, "error": "The wire had no rows."}))
        return
    print(json.dumps({"ok": True, "rows": rank(rows)}))


if __name__ == "__main__":
    main()
