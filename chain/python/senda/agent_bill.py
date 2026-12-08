"""The bill a platform agent and a third-party agent both write. The hash is SHA-512."""

from __future__ import annotations

import hashlib


def bill_body(kind: str, agent: str, pay_to: str, amount: str, resource: str, transaction: str = "") -> str:
    if kind not in ("platform", "third-party"):
        raise ValueError("kind")
    return "\n".join(["SENDA-BILL-1", kind, agent, pay_to, amount, resource, transaction])


def entry_hash(n: int, prev: str, body: str) -> str:
    if n < 1 or len(prev) != 128:
        raise ValueError("link")
    text = f"{n}\n{prev}\n{body}"
    return hashlib.sha512(text.encode()).hexdigest()


def checkpoint_due(n: int) -> bool:
    return n > 0 and n % 100 == 0


class Chain:
    def __init__(self) -> None:
        self.rows: list[dict[str, str | int]] = []

    def append(self, body: str) -> dict[str, str | int]:
        prev = str(self.rows[-1]["hash"]) if self.rows else "0" * 128
        n = int(self.rows[-1]["n"]) + 1 if self.rows else 1
        row = {"n": n, "prev": prev, "body": body, "hash": entry_hash(n, prev, body)}
        self.rows.append(row)
        return row
