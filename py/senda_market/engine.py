"""Turn Jupiter and CoinGecko books into one tape. A bad price does not get a row."""

import json
import sys

VENUES = {"Jupiter", "Trending", "Organic"}


def num(value) -> float:
    try:
        out = float(value)
    except (TypeError, ValueError):
        return 0.0
    if out != out or out in (float("inf"), float("-inf")):
        return 0.0
    return out


def coin(raw: dict) -> dict | None:
    mint = str(raw.get("id") or "")
    symbol = str(raw.get("symbol") or "").strip()
    price = num(raw.get("usdPrice"))
    if len(mint) < 32 or len(mint) > 48 or not symbol or not (0 < price < 1e12):
        return None
    stats = raw.get("stats24h") if isinstance(raw.get("stats24h"), dict) else {}
    icon = str(raw.get("icon") or "")
    return {
        "id": mint,
        "symbol": symbol[:16],
        "name": str(raw.get("name") or symbol)[:48],
        "price": price,
        "change": num(stats.get("priceChange")),
        "icon": icon if icon.startswith("https://") else "",
        "decimals": int(raw.get("decimals") or 6) if str(raw.get("decimals") or "").isdigit() or isinstance(raw.get("decimals"), int) else 6,
        "liq": num(raw.get("liquidity")),
        "volume": num(stats.get("buyVolume")) + num(stats.get("sellVolume")),
    }


def wide(raw: dict, venue: str) -> dict | None:
    row = coin(raw)
    if not row or venue not in VENUES:
        return None
    return {"mint": row["id"], "symbol": row["symbol"], "price": row["price"], "change": row["change"], "liq": row["liq"], "venue": venue}


def majors(body: dict) -> dict:
    out = {}
    for name in ("solana", "bitcoin", "ethereum"):
        row = body.get(name) if isinstance(body.get(name), dict) else None
        if not row:
            continue
        usd = num(row.get("usd"))
        if not (0 < usd < 1e12):
            continue
        out[name] = {"usd": usd, "usd_24h_change": num(row.get("usd_24h_change"))}
    return out


def main() -> None:
    try:
        raw = json.load(sys.stdin)
    except json.JSONDecodeError:
        print(json.dumps({"ok": False, "error": "The tape was not JSON."}))
        return
    books = raw.get("books") if isinstance(raw, dict) else None
    if not isinstance(books, list):
        print(json.dumps({"ok": False, "error": "The tape had no books."}))
        return
    coins = []
    wide_rows = []
    major = {}
    seen_coins = set()
    seen_wide = set()
    for book in books:
        if not isinstance(book, dict):
            continue
        name = str(book.get("name") or "")
        body = book.get("body")
        if name == "majors" and isinstance(body, dict):
            major = majors(body)
            continue
        if not isinstance(body, list):
            continue
        for raw_row in body:
            if not isinstance(raw_row, dict):
                continue
            if name == "coins":
                row = coin(raw_row)
                if row and row["id"] not in seen_coins:
                    seen_coins.add(row["id"])
                    coins.append(row)
            else:
                row = wide(raw_row, name)
                if row and row["mint"] not in seen_wide:
                    seen_wide.add(row["mint"])
                    wide_rows.append(row)
    print(json.dumps({"ok": True, "coins": coins[:100], "wide": wide_rows[:120], "majors": major}))


if __name__ == "__main__":
    main()
