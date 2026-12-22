"""SENDA-BILL-1. Seven lines, in this order, in every language."""

from __future__ import annotations

import hashlib

SCHEMA = "SENDA-BILL-1"
GENESIS = "0" * 128
_B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def b58decode(text: str) -> bytes:
    if not text or any(ch not in _B58 for ch in text):
        raise ValueError("base58")
    zeros = len(text) - len(text.lstrip("1"))
    n = 0
    for ch in text:
        n = n * 58 + _B58.index(ch)
    body = n.to_bytes((n.bit_length() + 7) // 8, "big") if n else b""
    return b"\x00" * zeros + body


def b58encode(raw: bytes) -> str:
    zeros = len(raw) - len(raw.lstrip(b"\x00"))
    n = int.from_bytes(raw, "big") if raw else 0
    out = ""
    while n:
        n, rem = divmod(n, 58)
        out = _B58[rem] + out
    return ("1" * zeros) + out


def atoms_from_usd(usd: str) -> str:
    text = usd.strip()
    if text.count(".") > 1 or not text or text[0] == "-":
        raise ValueError("amount")
    whole, dot, frac = text.partition(".")
    if not whole.isdigit() or (dot and (not frac.isdigit() or len(frac) > 2)):
        raise ValueError("amount")
    cents = int(whole) * 100 + int((frac + "00")[:2])
    if cents < 1 or cents > 10_000:
        raise ValueError("amount")
    return str(cents * 10_000)


def _field(text: str, size: int, label: str) -> str:
    try:
        raw = b58decode(text.strip())
    except ValueError as error:
        raise ValueError(label) from error
    if len(raw) != size:
        raise ValueError(label)
    return b58encode(raw)


def bill(
    kind: str,
    agent: str,
    pay_to: str,
    amount: str,
    resource: str,
    transaction: str = "",
) -> str:
    if kind not in ("platform", "third-party"):
        raise ValueError("kind")
    name = agent.strip()
    if not 1 <= len(name) <= 48 or any(ord(ch) < 32 or ord(ch) > 126 for ch in name):
        raise ValueError("agent")
    pay = _field(pay_to, 32, "payee")
    if not amount.isdigit() or amount[0] == "0":
        raise ValueError("amount")
    atoms = int(amount)
    if atoms < 10_000 or atoms > 100_000_000 or atoms % 10_000:
        raise ValueError("amount")
    path = resource.strip()
    if not path.startswith("/") or not 2 <= len(path) <= 64 or any(ch.isspace() for ch in path):
        raise ValueError("resource")
    tx_clean = transaction.strip()
    if not tx_clean:
        signature = ""
    elif len(tx_clean) == 64 and all(ch in "0123456789abcdef" for ch in tx_clean):
        signature = tx_clean
    else:
        signature = _field(tx_clean, 64, "signature")
    return "\n".join([SCHEMA, kind, name, pay, amount, path, signature])


def read_bill(body: str) -> dict[str, str]:
    lines = body.split("\n")
    if len(lines) != 7 or lines[0] != SCHEMA:
        raise ValueError("schema")
    written = bill(*lines[1:])
    if written != body:
        raise ValueError("canonical")
    keys = ("kind", "agent", "pay_to", "amount", "resource", "transaction")
    return dict(zip(keys, lines[1:]))


def entry_hash(n: int, prev: str, body: str) -> str:
    if n < 1 or len(prev) != 128:
        raise ValueError("link")
    return hashlib.sha512(f"{n}\n{prev}\n{body}".encode()).hexdigest()


def checkpoint_due(n: int) -> bool:
    return n > 0 and n % 100 == 0


def verify_chain(rows: list[dict[str, str | int]]) -> None:
    prev = GENESIS
    for row in rows:
        n = int(row["n"])
        if n < 1 or str(row["prev"]) != prev:
            raise ValueError(f"link {n}")
        hashed = entry_hash(n, str(row["prev"]), str(row["body"]))
        if hashed != row["hash"]:
            raise ValueError(f"hash {n}")
        read_bill(str(row["body"]))
        prev = hashed


class Chain:
    def __init__(self) -> None:
        self.rows: list[dict[str, str | int]] = []

    def append(self, body: str) -> dict[str, str | int]:
        read_bill(body)
        prev = str(self.rows[-1]["hash"]) if self.rows else GENESIS
        n = int(self.rows[-1]["n"]) + 1 if self.rows else 1
        row: dict[str, str | int] = {"n": n, "prev": prev, "body": body, "hash": entry_hash(n, prev, body)}
        self.rows.append(row)
        return row
