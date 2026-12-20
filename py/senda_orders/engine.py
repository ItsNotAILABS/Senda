"""The order rail and the fee on it. The wallet is asked once. This is the rule the desk calls."""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "chain" / "python"))

from senda.orders import RAILS, OrderBlocked, second_ask

FEE_BPS = {"market": 10, "limit": 5, "stop": 5, "twap": 5, "stock": 10}


def decide(kind: str) -> dict:
    rail = next((row for row in RAILS if row[1] == kind), None)
    if rail is None:
        return {"ok": False, "error": "That order is not on this ticket."}
    try:
        second_ask(kind)
        why = ""
    except OrderBlocked as exc:
        why = str(exc)
    venue, _, state = rail
    return {"ok": True, "ask": False, "rail": venue, "live": state == "live", "feeBps": FEE_BPS.get(kind, 0), "why": why}


def main() -> None:
    try:
        body = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError:
        json.dump({"ok": False, "error": "bad json"}, sys.stdout)
        return
    if not isinstance(body, dict):
        json.dump({"ok": False, "error": "bad json"}, sys.stdout)
        return
    json.dump(decide(str(body.get("kind") or "")), sys.stdout)


if __name__ == "__main__":
    main()
