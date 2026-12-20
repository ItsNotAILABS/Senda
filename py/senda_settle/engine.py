"""The rule for money that stays with Senda.

Four doors settle. A peer send is not one of them. The cash stays at
that door's destination. Usage opens for the same cents. There is no
split and no fee in this function. A replay does not open the cents
again. Spending usage does not move the cash.
"""

from __future__ import annotations

import json
import sys

MAX_CENTS = 1_000_000_00

DOORS: dict[str, dict[str, str]] = {
    "grok-usdc": {"destination": "Senda wallet", "opens": "grok"},
    "grok-sol": {"destination": "Senda SOL", "opens": "grok"},
    "grok-card": {"destination": "stripe", "opens": "grok"},
    "fund-card": {"destination": "stripe", "opens": "stripe-only"},
    "card-form": {"destination": "stripe", "opens": "stripe-only"},
}


def _whole(value: object) -> int | None:
    """A money count. Bool is an int in Python and is not a count."""
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value


def settle(doc: dict) -> dict:
    if not isinstance(doc, dict):
        return {"ok": False, "reason": "empty"}
    if doc.get("confirmed") is not True:
        return {"ok": False, "reason": "not confirmed"}
    cents = _whole(doc.get("cents"))
    receipt = doc.get("id")
    if cents is None or cents < 1 or cents > MAX_CENTS or not isinstance(receipt, str) or receipt == "":
        return {"ok": False, "reason": "empty"}
    door = DOORS.get(doc["door"]) if isinstance(doc.get("door"), str) else None
    if door is None:
        return {"ok": False, "reason": "unknown door"}
    if doc.get("seen") is True:
        return {"ok": True, "applied": False, "reason": "replay"}
    return {
        "ok": True,
        "applied": True,
        "destination": door["destination"],
        "opens": door["opens"],
        "opensCents": cents,
        "receivedCents": cents,
    }


def spend(doc: dict) -> dict:
    if not isinstance(doc, dict):
        return {"ok": False, "reason": "empty"}
    left = _whole(doc.get("leftCents"))
    cents = _whole(doc.get("cents"))
    if left is None or left < 0 or cents is None or cents < 1:
        return {"ok": False, "reason": "empty"}
    if cents > left:
        return {"ok": False, "reason": "short", "leftCents": left}
    return {"ok": True, "leftCents": left - cents, "cashMoved": False}


def main() -> None:
    raw = sys.stdin.read()
    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        json.dump({"ok": False, "reason": "bad json"}, sys.stdout)
        return
    if not isinstance(body, dict):
        json.dump({"ok": False, "reason": "bad json"}, sys.stdout)
        return
    out = spend(body) if "leftCents" in body else settle(body)
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
