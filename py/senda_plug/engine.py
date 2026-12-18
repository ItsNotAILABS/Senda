"""Which money door is armed, and which door a paid Stripe session belongs to.

A door with plug "none" is always armed. A door with plug "stripe" is armed
only when a secret is present. desk-fee is armed only when a fee account is
present. This does not charge a card, and it does not open Grok.
"""

from __future__ import annotations

import json
import sys

# plug "stripe" reads the secret. plug "none" never does. desk-fee is neither.
PLUGS: dict[str, str] = {
    "grok-card": "stripe",
    "fund-card": "stripe",
    "card-form": "stripe",
    "onramp": "stripe",
    "payout": "stripe",
    "issuing": "stripe",
    "grok-usdc": "none",
    "markets": "none",
    "house-rail": "none",
    "pay": "none",
    "payments": "none",
    "work": "none",
    "store": "none",
    "merchant": "none",
    "invoice": "none",
    "accept": "none",
    "agent-send": "none",
    "launch": "none",
    "contracts": "none",
    "cards": "none",
    "house-out": "none",
    "desk-fee": "fee-account",
}

DESKS: dict[str, str] = {
    "model": "grok-card",
    "fund": "fund-card",
    "card": "card-form",
    "": "card-form",
}


def armed(doc: dict) -> dict:
    """Say whether this door can run. A missing secret does not disarm USDC."""
    if not isinstance(doc, dict):
        return {"ok": False, "reason": "unknown door"}
    door = doc.get("door")
    plug = PLUGS.get(door) if isinstance(door, str) else None
    if plug is None:
        return {"ok": False, "reason": "unknown door"}
    if plug == "none":
        return {"ok": True, "armed": True, "plug": "none"}
    if plug == "fee-account":
        return {"ok": True, "armed": bool(doc.get("feeAccount")), "plug": "fee-account"}
    return {"ok": True, "armed": bool(doc.get("secret")), "plug": "stripe"}


def session_door(doc: dict) -> dict:
    """Name the door a paid session belongs to. This does not open Grok."""
    if not isinstance(doc, dict) or doc.get("paid") is not True:
        return {"ok": False, "reason": "not paid"}
    cents = doc.get("cents")
    # bool is a subclass of int. A boolean is not a cent amount.
    if isinstance(cents, bool) or not isinstance(cents, int) or cents < 1:
        return {"ok": False, "reason": "empty"}
    desk = doc.get("desk")
    door = DESKS.get(desk) if isinstance(desk, str) else None
    if door is None:
        return {"ok": False, "reason": "unknown desk"}
    return {"ok": True, "door": door, "cents": cents, "lands": "stripe"}


def _emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, separators=(",", ":")))
    sys.stdout.write("\n")


def main() -> None:
    raw = sys.stdin.read()
    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        _emit({"ok": False, "reason": "bad json"})
        return
    if not isinstance(body, dict):
        _emit({"ok": False, "reason": "bad json"})
        return
    if "desk" in body:
        _emit(session_door(body))
    else:
        _emit(armed(body))


if __name__ == "__main__":
    main()
