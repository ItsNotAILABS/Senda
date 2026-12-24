"""A buy stops when the book is more than 15% off its peak. A sell does not."""

from __future__ import annotations

import json
import sys

from .leverage import leverage

MAX_DRAWDOWN = 0.15


def drawdown(series: list) -> float:
    peak = 0.0
    worst = 0.0
    for value in series:
        if isinstance(value, bool) or not isinstance(value, (int, float)) or value <= 0:
            continue
        if value > peak:
            peak = float(value)
        if peak > 0:
            worst = max(worst, (peak - float(value)) / peak)
    return worst


def review(body: dict) -> dict:
    if body.get("op") in ("leverage_input", "leverage_review"):
        return leverage(body)
    side = body.get("side")
    if side not in ("buy", "sell"):
        return {"ok": False, "error": "That is not a side."}
    series = body.get("series") if isinstance(body.get("series"), list) else []
    dd = drawdown(series)
    if side == "buy" and dd > MAX_DRAWDOWN:
        return {
            "ok": True,
            "blocked": f"Buys are stopped. The book is {round(dd * 100)}% off its recent peak.",
            "usd": 0,
            "drawdown": dd,
        }
    usd = body.get("usd")
    cap = body.get("cap")
    if isinstance(usd, bool) or isinstance(cap, bool) or not isinstance(usd, (int, float)) or not isinstance(cap, (int, float)):
        return {"ok": False, "error": "That size is not a number."}
    send = min(float(usd), float(cap))
    if send < 0:
        send = 0
    return {"ok": True, "blocked": None, "usd": round(send, 2), "drawdown": dd}


def main() -> None:
    try:
        body = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError:
        json.dump({"ok": False, "error": "bad json"}, sys.stdout)
        return
    if not isinstance(body, dict):
        json.dump({"ok": False, "error": "bad json"}, sys.stdout)
        return
    json.dump(review(body), sys.stdout)


if __name__ == "__main__":
    main()
