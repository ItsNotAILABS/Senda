"""Paper Arena profile and swap rules. The bytes are hashed before they leave. The key is not hashed and not written."""

import hashlib
import json

ARENA = "https://paper-arena.senda-ai.trade"

_CAP = {
    "image/png": (150 * 1024, 600 * 1024),
    "image/jpeg": (150 * 1024, 600 * 1024),
    "image/webp": (150 * 1024, 600 * 1024),
    "image/gif": (150 * 1024, int(1.5 * 1024 * 1024)),
    "video/mp4": (0, 2 * 1024 * 1024),
    "video/webm": (0, 2 * 1024 * 1024),
}


class ArenaRefused(Exception):
    pass


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def accept_media(data: bytes, mime: str, avatar: bool) -> str:
    row = _CAP.get(mime)
    if row is None:
        raise ArenaRefused("Paper Arena takes png, jpeg, webp, gif, mp4, or webm.")
    cap = row[0] if avatar else row[1]
    if cap == 0:
        raise ArenaRefused("An avatar is a still image. A video is profile media.")
    if len(data) < 32:
        raise ArenaRefused("That file is empty.")
    if len(data) > cap:
        raise ArenaRefused(f"Paper Arena caps that file at {cap} bytes. This one is {len(data)}.")
    return digest(data)


def swap_body(frm: str, to: str, amount: float, order_id: str, note: str = "") -> str:
    if not order_id or amount <= 0:
        raise ArenaRefused("A swap needs an amount and its own id.")
    body = {"from": frm.upper(), "to": to.upper(), "amount": amount, "client_order_id": order_id}
    if note:
        body["note"] = note[:280]
    return json.dumps(body, separators=(",", ":"))


def path(suffix: str) -> str:
    if not suffix.startswith("/") or ".." in suffix:
        raise ArenaRefused("That arena path is not one this desk calls.")
    return f"{ARENA}/api/v1{suffix}"
