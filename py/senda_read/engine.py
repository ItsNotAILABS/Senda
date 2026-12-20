"""Read a publisher page. Google News wrappers are opened to the real URL first."""

import html
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36"
SKIP = re.compile(
    r"cookie|subscribe to|sign up|newsletter|privacy policy|all rights reserved|"
    r"journalistic independence|advertisement|sponsored content",
    re.I,
)
PROMO = re.compile(r"^(magazine:|also read|read more|related:|watch:|video:)", re.I)


def fetch(url: str) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "en-US,en;q=0.9",
            "Cookie": "CONSENT=YES+",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.read(900_000).decode("utf-8", errors="ignore")
    except urllib.error.HTTPError as err:
        body = err.read(200_000).decode("utf-8", errors="ignore")
        if "<p" in body.lower() or "articleBody" in body:
            return body
        raise ValueError("The publisher did not send the piece.") from None


def unwrap_google(url: str) -> str:
    if "news.google.com" not in url or "/articles/" not in url:
        return url
    page = fetch(url)
    art = re.search(r'data-n-a-id="([^"]+)"', page)
    ts = re.search(r'data-n-a-ts="(\d+)"', page)
    sg = re.search(r'data-n-a-sg="([^"]+)"', page)
    if not (art and ts and sg):
        return url
    inner = [
        "garturlreq",
        [["X", "X", ["X", "X"], None, None, 1, 1, "US:en", None, 1, None, None, None, None, None, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, None, 0, 0, None, 0],
        art.group(1),
        int(ts.group(1)),
        sg.group(1),
    ]
    payload = [[["Fbv4je", json.dumps(inner, separators=(",", ":")), None, "1"]]]
    body = urllib.parse.urlencode({"f.req": json.dumps(payload, separators=(",", ":"))}).encode()
    req = urllib.request.Request(
        "https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=Fbv4je",
        data=body,
        headers={"Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": UA},
    )
    with urllib.request.urlopen(req, timeout=10) as res:
        raw = res.read().decode("utf-8", errors="ignore")
    found = re.findall(r'https?://[^\\"]+', raw)
    for hit in found:
        if "news.google." not in hit and "googleusercontent" not in hit:
            return hit
    return url


def meta(page: str, name: str) -> str:
    patterns = (
        rf'<meta[^>]+(?:property|name)=["\']{name}["\'][^>]+content=["\']([\s\S]*?)["\']',
        rf'<meta[^>]+content=["\']([\s\S]*?)["\'][^>]+(?:property|name)=["\']{name}["\']',
    )
    for pattern in patterns:
        hit = re.search(pattern, page, re.I)
        if hit:
            return plain(hit.group(1))
    return ""


def plain(raw: str) -> str:
    text = re.sub(r"<script[\s\S]*?</script>", " ", raw, flags=re.I)
    text = re.sub(r"<style[\s\S]*?</style>", " ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def publisher_from(page: str, current: str) -> str:
    found = meta(page, "og:url")
    if found.startswith("http") and "news.google." not in found:
        return found
    for hit in re.findall(r'https?://[^"\'\s<>]+', page):
        if "news.google." in hit or "googleusercontent" in hit or "gstatic" in hit:
            continue
        if any(hit.endswith(ext) for ext in (".js", ".css", ".png", ".jpg", ".svg", ".woff")):
            continue
        if hit != current and len(hit) > 20:
            return hit.split("&")[0]
    return current


def keep(line: str) -> bool:
    if len(line) < 28 or SKIP.search(line) or PROMO.search(line):
        return False
    if re.search(r"edgesuite|reference #|access denied|just a moment", line, re.I):
        return False
    if re.match(r"https?://", line):
        return False
    return True


def pack(text: str) -> list[str]:
    parts = [plain(part) for part in re.split(r"\n+", text)]
    parts = [part for part in parts if part]
    if len(parts) == 1 and len(parts[0]) > 420:
        sentences = re.split(r"(?<=[.!?])\s+", parts[0])
        rows: list[str] = []
        buf = ""
        for sentence in sentences:
            if buf and len(buf) + len(sentence) > 480:
                rows.append(buf.strip())
                buf = sentence
            else:
                buf = f"{buf} {sentence}".strip()
        if buf:
            rows.append(buf.strip())
        return [row for row in rows if keep(row)]
    return [part for part in parts if keep(part)]


def from_jsonld(page: str) -> list[str]:
    rows: list[str] = []
    for block in re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>([\s\S]*?)</script>', page, re.I):
        try:
            data = json.loads(block)
        except Exception:
            continue
        nodes = data if isinstance(data, list) else [data]
        extra: list[dict] = []
        for node in nodes:
            if isinstance(node, dict) and isinstance(node.get("@graph"), list):
                extra.extend(item for item in node["@graph"] if isinstance(item, dict))
        for node in nodes + extra:
            if not isinstance(node, dict):
                continue
            body = node.get("articleBody") or ""
            if not isinstance(body, str) or len(body) < 80:
                continue
            rows.extend(pack(body))
    return dedupe(rows)


def strip_chrome(page: str) -> str:
    return re.sub(r"<(script|style|nav|footer|aside|noscript|header)\b[\s\S]*?</\1>", " ", page, flags=re.I)


def html_paragraphs(page: str) -> list[str]:
    source = strip_chrome(page)
    rows: list[str] = []
    for hit in re.findall(r"<p\b[^>]*>([\s\S]*?)</p>", source, re.I):
        line = plain(hit)
        if len(line) > 280:
            rows.extend(pack(line))
        elif keep(line):
            rows.append(line)
    if sum(len(row) for row in rows) < 700:
        art = re.search(r"<article\b[^>]*>([\s\S]*?)</article>", source, re.I)
        if art:
            text = plain(re.sub(r"<[^>]+>", "\n", art.group(1)))
            rows = longer(rows, pack(text))
    return dedupe(rows)


def dedupe(rows: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for row in rows:
        key = row[:180]
        if key in seen:
            continue
        seen.add(key)
        out.append(row)
    return out


def longer(left: list[str], right: list[str]) -> list[str]:
    if sum(len(row) for row in right) > sum(len(row) for row in left):
        return right
    return left


def blocked(page: str) -> bool:
    head = page[:5000].lower()
    if "errors.edgesuite.net" in head:
        return True
    if "reference #" in head and "akamai" in head:
        return True
    if "just a moment" in head and "cloudflare" in head:
        return True
    return False


def paragraphs(page: str) -> list[str]:
    if blocked(page):
        return []
    rows = longer(html_paragraphs(page), from_jsonld(page))
    if not rows:
        blurb = meta(page, "og:description") or meta(page, "description")
        if len(blurb) > 40 and "<" not in blurb:
            rows.append(blurb)
    kept: list[str] = []
    total = 0
    for row in rows:
        if len(kept) == 64 or total > 18_000:
            break
        kept.append(row)
        total += len(row)
    return kept


def read(url: str) -> dict:
    if not url.startswith("https://"):
        raise ValueError("https only")
    opened = unwrap_google(url)
    if "news.google." in opened:
        raise ValueError("The publisher link did not open.")
    page = fetch(opened)
    title = meta(page, "og:title")
    if not title:
        hit = re.search(r"<title[^>]*>([\s\S]*?)</title>", page, re.I)
        title = plain(hit.group(1)) if hit else ""
    body = paragraphs(page)
    image = meta(page, "og:image")
    if not image.startswith("http") or re.search(r"logo|icon|sprite|pixel|1x1|badge|banner|wordmark|favicon", image, re.I):
        image = ""
    head = plain(title).lower()
    peeled: list[str] = []
    for row in body:
        text = row
        if len(head) > 12 and text.lower().startswith(head):
            text = text[len(head):].lstrip(" :—-|·")
        if len(text) > 280:
            peeled.extend(part for part in pack(text) if keep(part))
        elif keep(text):
            peeled.append(text)
    if peeled:
        body = peeled
    if not body:
        raise ValueError("The publisher did not send the piece.")
    return {"title": title, "paragraphs": body, "image": image, "resolved": opened}


def main() -> None:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
        print(json.dumps(read(str(payload.get("url") or ""))))
    except Exception as error:
        print(json.dumps({"error": str(error)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
