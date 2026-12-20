"""What an account is allowed to store. A key never qualifies."""

import json
import re
import sys

SOL = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")
EVM = re.compile(r"^0x[a-fA-F0-9]{40}$")
STICKER = re.compile(r"^/(markets|stickers)/[a-z0-9._-]{1,80}$")


def clip(value: object, n: int) -> str:
    text = value if isinstance(value, str) else ""
    text = " ".join(text.split())
    return text[:n]


def address(doc: dict) -> dict:
    kind = doc.get("kind") if doc.get("kind") in {"solana", "evm"} else "solana"
    raw = str(doc.get("address") or "").strip()
    if kind == "evm":
        if not EVM.match(raw):
            return {"ok": False, "error": "Not a Base address."}
        return {"ok": True, "kind": "evm", "address": raw}
    if not SOL.match(raw):
        return {"ok": False, "error": "Not a Solana address."}
    return {"ok": True, "kind": "solana", "address": raw}


def profile(doc: dict) -> dict:
    name = clip(doc.get("name"), 32)
    badge = str(doc.get("badge") or "")
    if badge.startswith("data:image/"):
        if len(badge) > 400_000:
            return {"ok": False, "error": "That picture is too large."}
    elif badge and not badge.startswith("/markets/"):
        return {"ok": False, "error": "That picture is not one this desk keeps."}
    elif len(badge) > 160:
        return {"ok": False, "error": "That picture is not one this desk keeps."}
    raw = doc.get("stickers") if isinstance(doc.get("stickers"), list) else []
    stickers = []
    for item in raw[:3]:
        src = str(item or "")
        if STICKER.match(src) and src not in stickers:
            stickers.append(src)
    return {"ok": True, "name": name, "badge": badge, "stickers": stickers}


def main() -> None:
    try:
        raw = json.load(sys.stdin)
    except json.JSONDecodeError:
        print(json.dumps({"ok": False, "error": "The account was not JSON."}))
        return
    if not isinstance(raw, dict):
        print(json.dumps({"ok": False, "error": "The account was not a row."}))
        return
    op = raw.get("op")
    if op == "address":
        print(json.dumps(address(raw)))
        return
    if op == "profile":
        print(json.dumps(profile(raw)))
        return
    print(json.dumps({"ok": False, "error": "That is not an account action."}))


if __name__ == "__main__":
    main()
