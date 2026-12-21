"""Pick one status from the nodes that answered.

A processed signature is not confirmed. It becomes confirmed only when a
node returned the transaction body with no error. A failure on any node
wins. Nothing is invented when every node was silent.
"""

from __future__ import annotations

import json
import sys

RANK = {"unverified": 0, "processing": 1, "confirmed": 2, "finalized": 3}


def one(row: dict) -> str:
    if not isinstance(row, dict):
        return "unverified"
    if row.get("err") is True:
        return "failed"
    status = row.get("status") if isinstance(row.get("status"), str) else ""
    landed = row.get("landed") is True
    if status == "finalized":
        return "finalized"
    if status == "confirmed":
        return "confirmed"
    if status == "processed":
        return "confirmed" if landed else "processing"
    if landed:
        return "confirmed"
    return "unverified"


def face(rows: list) -> dict:
    if not isinstance(rows, list) or not rows:
        return {"ok": False, "reason": "no sources"}
    best = "unverified"
    for row in rows:
        got = one(row)
        if got == "failed":
            return {"ok": True, "status": "failed"}
        if RANK.get(got, 0) > RANK.get(best, 0):
            best = got
    return {"ok": True, "status": best}


def faces(groups: list) -> dict:
    if not isinstance(groups, list) or not groups or len(groups) > 12:
        return {"ok": False, "reason": "no sources"}
    out = []
    for group in groups:
        if not isinstance(group, dict):
            return {"ok": False, "reason": "no sources"}
        signature = group.get("signature")
        if not isinstance(signature, str) or len(signature) < 80:
            return {"ok": False, "reason": "no sources"}
        decided = face(group.get("rows") if isinstance(group.get("rows"), list) else [])
        if not decided.get("ok"):
            return decided
        out.append({"signature": signature, "status": decided["status"]})
    return {"ok": True, "rows": out}


def main() -> None:
    raw = sys.stdin.read()
    try:
        body = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        body = {}
    op = body.get("op")
    if op == "face":
        out = face(body.get("rows") if isinstance(body.get("rows"), list) else [])
    elif op == "faces":
        out = faces(body.get("groups") if isinstance(body.get("groups"), list) else [])
    else:
        out = {"ok": False, "reason": "unknown"}
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
