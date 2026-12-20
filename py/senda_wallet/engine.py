"""Admit a Solana message before the phone key signs it.

One required signer. Legacy or v0. The secret never enters this process.
"""

from __future__ import annotations

import json
import sys

MAX = 1232


def admit(message: str) -> dict:
    if not isinstance(message, str):
        return {"ok": False, "reason": "no message"}
    try:
        raw = bytes.fromhex(message)
    except ValueError:
        return {"ok": False, "reason": "no message"}
    if len(raw) < 64 or len(raw) > MAX:
        return {"ok": False, "reason": "message size"}
    if raw[0] & 0x80:
        if len(raw) < 66 or raw[1] != 1:
            return {"ok": False, "reason": "not one signer"}
        return {"ok": True, "kind": "v0", "bytes": len(raw)}
    if raw[0] != 1:
        return {"ok": False, "reason": "not one signer"}
    return {"ok": True, "kind": "legacy", "bytes": len(raw)}


def main() -> None:
    raw = sys.stdin.read()
    try:
        body = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        body = {}
    op = body.get("op")
    if op == "admit":
        out = admit(body.get("message", ""))
    else:
        out = {"ok": False, "reason": "unknown"}
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
