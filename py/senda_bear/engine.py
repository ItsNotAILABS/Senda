"""The stranger walk for a bearer ticket.

Integer atoms. 10 bps stays with the fee account. The ticket keeps the rest.
A fee transfer is refused unless that account is created first.
A claim is final, failed, or still confirming. An empty read is not
"open the link again" when a claim already paid.
"""

from __future__ import annotations

import json
import sys

FEE_BPS = 10


def split_fund(raw: int, dest_exists: bool = False, fee_exists: bool = False) -> dict:
    if isinstance(raw, bool) or not isinstance(raw, int) or raw < 1:
        return {"ok": False, "reason": "empty"}
    fee = (raw * FEE_BPS) // 10_000
    steps = []
    if not dest_exists:
        steps.append("create-dest")
    if fee > 0 and not fee_exists:
        steps.append("create-fee")
    steps.append("transfer-ticket")
    if fee > 0:
        steps.append("transfer-fee")
    if "transfer-fee" in steps and "create-fee" in steps and steps.index("create-fee") > steps.index("transfer-fee"):
        return {"ok": False, "reason": "fee before create"}
    return {"ok": True, "ticket": raw - fee, "fee": fee, "steps": steps}


def witness(status: str | None, err: bool, answered: bool) -> dict:
    if not answered:
        return {"ok": True, "face": "confirming"}
    if err:
        return {"ok": True, "face": "failed"}
    if status in ("confirmed", "finalized"):
        return {"ok": True, "face": "final"}
    return {"ok": True, "face": "confirming"}


def claim(open_ticket: bool, already: str) -> dict:
    if already:
        return {"ok": True, "face": "claimed", "to": already, "again": False}
    if not open_ticket:
        return {"ok": False, "reason": "empty", "line": "The chain did not answer. This ticket stays here. Retry the read."}
    return {"ok": True, "face": "open", "again": True}


def claim_dest(tx: dict, bearer: str) -> str:
    meta = (tx or {}).get("meta") or {}
    pre: dict[str, int] = {}
    post: dict[str, int] = {}
    for row in meta.get("preTokenBalances") or []:
        owner = row.get("owner")
        if owner:
            pre[owner] = pre.get(owner, 0) + int((row.get("uiTokenAmount") or {}).get("amount") or 0)
    for row in meta.get("postTokenBalances") or []:
        owner = row.get("owner")
        if owner:
            post[owner] = post.get(owner, 0) + int((row.get("uiTokenAmount") or {}).get("amount") or 0)
    before = pre.get(bearer, 0)
    after = post.get(bearer, 0)
    if before == 0 or after != 0:
        return ""
    best = ""
    gain = 0
    for owner in set(pre) | set(post):
        if owner == bearer:
            continue
        up = post.get(owner, 0) - pre.get(owner, 0)
        if up > gain:
            gain = up
            best = owner
    return best


def main() -> None:
    try:
        body = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError:
        json.dump({"ok": False, "reason": "bad json"}, sys.stdout)
        return
    if "raw" in body:
        json.dump(split_fund(body.get("raw"), bool(body.get("dest_exists")), bool(body.get("fee_exists"))), sys.stdout)
        return
    if "status" in body or "answered" in body:
        json.dump(witness(body.get("status"), bool(body.get("err")), bool(body.get("answered"))), sys.stdout)
        return
    json.dump(claim(bool(body.get("open")), str(body.get("already") or "")), sys.stdout)


if __name__ == "__main__":
    main()
