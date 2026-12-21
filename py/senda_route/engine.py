"""A buy is not one venue.

Jupiter, Jupiter Ultra, the meta-aggregator, Raydium, and DFlow are all asked.
This process does not sign and it does not hold a key. Phantom signs the best.
"""

from __future__ import annotations

import json
import sys

VENUES = (
    "Jupiter",
    "Jupiter Ultra",
    "Meta-aggregator",
    "Raydium",
    "DFlow",
)


def law() -> dict:
    return {
        "ok": True,
        "signs": False,
        "only": None,
        "venues": list(VENUES),
        "line": "The buy asks Jupiter, Ultra, the meta-aggregator, Raydium, and DFlow. Phantom signs the best.",
    }


def refuse_only(only) -> dict:
    if only is None or (isinstance(only, str) and not only.strip()):
        return {"ok": True, "only": None}
    return {"ok": False, "reason": "one venue"}


def _out(value) -> int:
    if isinstance(value, bool) or value is None:
        return 0
    if isinstance(value, int):
        return value if value > 0 else 0
    text = str(value).strip()
    if not text.isdigit():
        return 0
    return int(text)


def _impact(value) -> float:
    try:
        impact = abs(float(value))
    except (TypeError, ValueError):
        return 99.0
    if impact != impact or impact in (float("inf"), float("-inf")):
        return 99.0
    return impact


def pick(quotes) -> dict:
    """The best fill inside 1%. A quiet venue is not a no. This does not sign."""
    base = {"signs": False, "only": None, "venues": list(VENUES)}
    if not isinstance(quotes, list) or not quotes:
        return {"ok": False, "reason": "no quotes", **base, "asked": []}
    asked: list[str] = []
    best: dict | None = None
    busy = False
    for row in quotes:
        if not isinstance(row, dict):
            continue
        venue = str(row.get("venue") or "").strip()
        if venue not in VENUES:
            continue
        if venue not in asked:
            asked.append(venue)
        if row.get("busy") is True:
            busy = True
            continue
        out = _out(row.get("out"))
        impact = _impact(row.get("impact"))
        if out <= 0 or impact > 1:
            continue
        if best is None or out > best["out"]:
            floor = str(row.get("floor") or "")
            best = {"venue": venue, "out": out, "impact": impact, "floor": floor if floor.isdigit() else ""}
    if best:
        return {"ok": True, **base, "asked": asked, "best": best}
    return {"ok": False, "reason": "busy" if busy else "none", **base, "asked": asked}


def list_note(filled) -> dict:
    """The sentence on the verified list. Not a Jupiter-only book."""
    try:
        count = int(filled)
    except (TypeError, ValueError):
        count = 0
    if count < 0:
        count = 0
    if count:
        line = (
            f"{count} names filled $25 inside 1%. Jupiter, Raydium, and DFlow were asked. "
            "Ultra and the meta-aggregator are asked when a wallet is on the trade."
        )
    else:
        line = (
            "No asked venue filled $25 inside 1%. "
            "Ultra and the meta-aggregator are asked when a wallet is on the trade."
        )
    return {"ok": True, "signs": False, "only": None, "venues": list(VENUES), "line": line}


def main() -> None:
    try:
        body = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError:
        json.dump({"ok": False, "reason": "bad json"}, sys.stdout)
        return
    if "only" in body:
        refused = refuse_only(body.get("only"))
        if not refused["ok"]:
            json.dump(refused, sys.stdout)
            return
    if "quotes" in body:
        json.dump(pick(body.get("quotes")), sys.stdout)
        return
    if "filled" in body:
        json.dump(list_note(body.get("filled")), sys.stdout)
        return
    json.dump(law(), sys.stdout)


if __name__ == "__main__":
    main()
