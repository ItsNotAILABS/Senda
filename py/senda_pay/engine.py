"""A signature is a payment only after the chain has seen it and the row is one we can store."""

import json
import re
import sys

SIG = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{64,100}$")
SIDES = {"buy", "sell", "send"}


def main() -> None:
    try:
        raw = json.load(sys.stdin)
    except json.JSONDecodeError:
        print(json.dumps({"ok": False, "error": "The payment was not JSON."}))
        return
    if not isinstance(raw, dict):
        print(json.dumps({"ok": False, "error": "The payment was not a row."}))
        return
    sig = str(raw.get("signature") or "")
    side = str(raw.get("side") or "")
    sight = str(raw.get("sight") or "")
    usd = raw.get("usd")
    if not SIG.match(sig):
        print(json.dumps({"ok": False, "error": "That is not a signature."}))
        return
    if side not in SIDES:
        print(json.dumps({"ok": False, "error": "That is not a side."}))
        return
    if sight not in {"ok", "err"}:
        print(json.dumps({"ok": False, "error": "The chain has not seen that signature."}))
        return
    try:
        amount = float(usd or 0)
    except (TypeError, ValueError):
        amount = -1
    if amount < 0 or amount > 1e12 or amount != amount:
        print(json.dumps({"ok": False, "error": "That amount is not one this book stores."}))
        return
    print(json.dumps({"ok": True, "signature": sig, "side": side, "sight": sight, "usd": amount}))


if __name__ == "__main__":
    main()
