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


def dca(body: dict) -> dict:
    rounds = body.get("rounds")
    days = body.get("everyDays")
    usd = body.get("usd")
    strategy = body.get("strategy")
    if not isinstance(rounds, int) or isinstance(rounds, bool) or rounds < 2 or rounds > 52:
        return {"ok": False, "error": "A DCA is 2 to 52 rounds. Nothing was opened."}
    if not isinstance(days, int) or isinstance(days, bool) or days < 1 or days > 365:
        return {"ok": False, "error": "Each round waits 1 to 365 days. Nothing was opened."}
    if isinstance(usd, bool) or not isinstance(usd, (int, float)) or usd < 20:
        return {"ok": False, "error": "Two rounds at Jupiter's $10 minimum need at least $20. Nothing was opened."}
    whole = round(float(usd), 2)
    per = int((whole / rounds) * 100) / 100
    if per < 10:
        return {"ok": False, "error": "Each round has to be at least $10. Use fewer rounds. Nothing was opened."}
    spent = round(per * (rounds - 1), 2)
    last = round(whole - spent, 2)
    if last < 10:
        return {"ok": False, "error": "The last round would be under $10. Nothing was opened."}
    low = body.get("minUsd")
    high = body.get("maxUsd")
    if strategy == "band":
        if isinstance(low, bool) or isinstance(high, bool) or not isinstance(low, (int, float)) or not isinstance(high, (int, float)) or not (low > 0) or not (high > low):
            return {"ok": False, "error": "A price band needs a low and a high, with the high above the low. Nothing was opened."}
    elif strategy != "time":
        return {"ok": False, "error": "That is not a DCA."}
    return {
        "ok": True,
        "strategy": strategy,
        "rounds": rounds,
        "everySeconds": days * 86400,
        "perRound": per,
        "lastRound": last,
        "minUsd": low if strategy == "band" else None,
        "maxUsd": high if strategy == "band" else None,
    }


def main() -> None:
    try:
        body = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError:
        json.dump({"ok": False, "error": "bad json"}, sys.stdout)
        return
    if not isinstance(body, dict):
        json.dump({"ok": False, "error": "bad json"}, sys.stdout)
        return
    if body.get("op") == "dca":
        json.dump(dca(body), sys.stdout)
        return
    json.dump(decide(str(body.get("kind") or "")), sys.stdout)


if __name__ == "__main__":
    main()
