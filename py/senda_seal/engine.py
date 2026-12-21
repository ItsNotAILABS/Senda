"""Veil and vault.

A veil picture is ciphertext. The opening key is separate, and it is not a PIN.
A vault picture opens only with the PIN. A wrong PIN returns nothing.

The phone runs this same construction. This file is the one the tests lock.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import base64

ROUNDS = 200_000


def b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def b64d(text: str) -> bytes:
    pad = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode(text + pad)


def keystream(key: bytes, nonce: bytes, size: int) -> bytes:
    return hashlib.shake_256(b"senda-seal-v1" + key + nonce).digest(size)


def tag(key: bytes, nonce: bytes, cipher: bytes) -> bytes:
    return hmac.new(key, b"senda-seal-mac-v1" + nonce + cipher, hashlib.sha512).digest()


def box(plain: bytes, key: bytes, nonce: bytes) -> bytes:
    stream = keystream(key, nonce, len(plain))
    cipher = bytes(a ^ b for a, b in zip(plain, stream))
    return nonce + tag(key, nonce, cipher) + cipher


def unbox(packed: bytes, key: bytes) -> bytes | None:
    if len(packed) < 80:
        return None
    nonce, mac, cipher = packed[:16], packed[16:80], packed[80:]
    if not hmac.compare_digest(mac, tag(key, nonce, cipher)):
        return None
    stream = keystream(key, nonce, len(cipher))
    return bytes(a ^ b for a, b in zip(cipher, stream))


def veil_key(opening: bytes) -> bytes:
    return hashlib.shake_256(b"senda-veil-v1" + opening).digest(32)


def vault_key(pin: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha512", pin.encode(), salt, ROUNDS, dklen=32)


def seal_veil(secret: bytes, opening: bytes | None = None, nonce: bytes | None = None) -> dict:
    if len(secret) != 64:
        return {"ok": False, "reason": "key"}
    opening = opening if opening is not None else os.urandom(16)
    nonce = nonce if nonce is not None else os.urandom(16)
    packed = box(secret, veil_key(opening), nonce)
    return {"ok": True, "blob": "vl1." + b64e(packed), "key": b64e(opening)}


def open_veil(blob: str, opening: str) -> dict:
    if not blob.startswith("vl1."):
        return {"ok": False, "reason": "kind"}
    try:
        plain = unbox(b64d(blob[4:]), veil_key(b64d(opening)))
    except Exception:
        return {"ok": False, "reason": "closed"}
    if plain is None or len(plain) != 64:
        return {"ok": False, "reason": "closed"}
    return {"ok": True, "secret": b64e(plain)}


def seal_vault(secret: bytes, pin: str, salt: bytes | None = None, nonce: bytes | None = None) -> dict:
    if len(secret) != 64:
        return {"ok": False, "reason": "key"}
    if len(pin) != 6 or not pin.isdigit():
        return {"ok": False, "reason": "pin"}
    salt = salt if salt is not None else os.urandom(16)
    nonce = nonce if nonce is not None else os.urandom(16)
    packed = salt + box(secret, vault_key(pin, salt), nonce)
    return {"ok": True, "blob": "vt1." + b64e(packed)}


def open_vault(blob: str, pin: str) -> dict:
    if not blob.startswith("vt1.") or len(pin) != 6 or not pin.isdigit():
        return {"ok": False, "reason": "closed"}
    try:
        packed = b64d(blob[4:])
    except Exception:
        return {"ok": False, "reason": "closed"}
    if len(packed) < 16 + 80:
        return {"ok": False, "reason": "closed"}
    salt, body = packed[:16], packed[16:]
    plain = unbox(body, vault_key(pin, salt))
    if plain is None or len(plain) != 64:
        return {"ok": False, "reason": "closed"}
    return {"ok": True, "secret": b64e(plain)}


def _mul(a: int, b: int) -> int:
    p = 0
    for _ in range(8):
        if b & 1:
            p ^= a
        hi = a & 0x80
        a = (a << 1) & 0xFF
        if hi:
            a ^= 0x1B
        b >>= 1
    return p


def _inv(a: int) -> int:
    if a == 0:
        raise ValueError("zero")
    r = 1
    p = a
    e = 254
    while e:
        if e & 1:
            r = _mul(r, p)
        p = _mul(p, p)
        e >>= 1
    return r


def _zero(x1: int, y1: int, x2: int, y2: int) -> int:
    span = x1 ^ x2
    return _mul(y1, _mul(x2, _inv(span))) ^ _mul(y2, _mul(x1, _inv(span)))


def _share_at(secret: bytes, coeff: bytes, x: int) -> bytes:
    return bytes(secret[i] ^ _mul(coeff[i], x) for i in range(64))


def line_split(secret: bytes, coeff: bytes | None = None) -> dict:
    if len(secret) != 64:
        return {"ok": False, "reason": "key"}
    slope = coeff if coeff is not None else os.urandom(64)
    if len(slope) != 64:
        return {"ok": False, "reason": "key"}
    return {
        "ok": True,
        "wallet": "w1." + b64e(_share_at(secret, slope, 1)),
        "pocket": "p1." + b64e(_share_at(secret, slope, 2)),
        "paper": "r1." + b64e(_share_at(secret, slope, 3)),
    }


def _line_part(text: str) -> tuple[int, bytes] | None:
    marks = {"w1.": 1, "p1.": 2, "r1.": 3}
    for prefix, x in marks.items():
        if text.startswith(prefix):
            try:
                raw = b64d(text[len(prefix):])
            except Exception:
                return None
            if len(raw) != 64:
                return None
            return x, raw
    return None


def line_join(left: str, right: str) -> dict:
    a = _line_part(left.strip())
    b = _line_part(right.strip())
    if not a or not b or a[0] == b[0]:
        return {"ok": False, "reason": "shares"}
    secret = bytes(_zero(a[0], a[1][i], b[0], b[1][i]) for i in range(64))
    return {"ok": True, "secret": b64e(secret)}


def main() -> None:
    body = json.loads(sys.stdin.read() or "{}")
    op = body.get("op")
    secret = b64d(body["secret"]) if body.get("secret") else b""
    if op == "veil":
        out = seal_veil(secret)
    elif op == "open-veil":
        out = open_veil(str(body.get("blob") or ""), str(body.get("key") or ""))
    elif op == "vault":
        out = seal_vault(secret, str(body.get("pin") or ""))
    elif op == "open-vault":
        out = open_vault(str(body.get("blob") or ""), str(body.get("pin") or ""))
    elif op == "line":
        out = line_split(secret, b64d(body["coeff"]) if body.get("coeff") else None)
    elif op == "open-line":
        out = line_join(str(body.get("left") or ""), str(body.get("right") or ""))
    else:
        out = {"ok": False, "reason": "op"}
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
