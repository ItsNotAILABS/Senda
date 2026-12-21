"""First claim wins. The fee is the same 10 bps cut as BearerTicket.fund. No second fee."""

from __future__ import annotations

import json
import sys

from senda_bear.engine import split_fund

# Live Solana USDC sits on the key. This book is the ERC-20 twin, not a second escrow.


class Book:
    def __init__(self, fee_to: str) -> None:
        if not fee_to:
            raise ValueError("empty")
        self.fee_to = fee_to
        self.tickets: dict[str, dict] = {}
        self.balances: dict[tuple[str, str], int] = {}

    def mint(self, who: str, token: str, amount: int) -> None:
        self.balances[(who, token)] = self.balances.get((who, token), 0) + amount

    def _move(self, token: str, src: str, dst: str, amount: int) -> None:
        have = self.balances.get((src, token), 0)
        if amount < 1 or have < amount:
            raise ValueError("empty")
        self.balances[(src, token)] = have - amount
        self.balances[(dst, token)] = self.balances.get((dst, token), 0) + amount

    def fund(self, id: str, token: str, raw: int, sender: str) -> dict:
        cut = split_fund(raw)
        if not cut["ok"] or not id or not token:
            raise ValueError("empty")
        cur = self.tickets.get(id)
        if cur and (cur["open"] or cur["claimer"]):
            raise ValueError("already")
        keep = int(cut["ticket"])
        fee = int(cut["fee"])
        if keep < 1:
            raise ValueError("empty")
        self._move(token, sender, "contract", keep)
        if fee:
            self._move(token, sender, self.fee_to, fee)
        self.tickets[id] = {"token": token, "amount": keep, "claimer": "", "open": True}
        return {"ok": True, "ticket": keep, "fee": fee, "steps": cut["steps"]}

    def claim(self, id: str, sender: str) -> dict:
        row = self.tickets.get(id)
        if not row or not row["open"]:
            return {"ok": True, "face": "claimed", "claimer": (row or {}).get("claimer", ""), "again": False}
        amount = int(row["amount"])
        token = str(row["token"])
        row["open"] = False
        row["amount"] = 0
        row["claimer"] = sender
        self._move(token, "contract", sender, amount)
        return {"ok": True, "face": "final", "claimer": sender, "amount": amount, "again": False}


_ROWS: dict[str, dict[str, str]] = {
    "ticket": {
        "owner": "senda_ticket",
        "holds": "key",
        "contract": "BearerTicket",
        "shield": "senda-shield",
        "line": "The key holds the USDC. No program escrows it. BearerTicket is the same 10 bps and first-claim rule for an ERC-20 chain, and this book is that contract. SendaShield reads the fund. Hiding the amount is the confidential rail, not this ticket.",
    },
    "voucher": {
        "owner": "senda_ticket",
        "holds": "key",
        "contract": "BearerTicket",
        "shield": "senda-shield",
        "line": "The key holds the USDC. The slice is an app rule. Another Solana tool with the secret can ignore it. BearerTicket is the ERC-20 twin. SendaShield reads the fund.",
    },
    "time": {
        "owner": "senda_ticket",
        "holds": "key",
        "contract": "BearerTicket",
        "shield": "senda-shield",
        "line": "The key holds the USDC. The date is an app rule. Another tool with the secret can open it early. BearerTicket is the ERC-20 twin. SendaShield reads the fund.",
    },
    "split": {
        "owner": "senda_ticket",
        "holds": "key",
        "contract": "BearerTicket",
        "shield": "senda-shield",
        "line": "One fund, then new keys. The 10 bps is taken once. Each new ticket is its own code. BearerTicket is the ERC-20 twin. SendaShield reads that fund.",
    },
    "veil": {
        "owner": "senda_seal",
        "holds": "key",
        "contract": "BearerTicket",
        "shield": "senda-shield",
        "line": "senda_seal owns the picture. The opening key is not in it. The USDC still sits on a key, and the chain still shows the move. SendaShield reads that move. This is not the confidential rail.",
    },
    "vault": {
        "owner": "senda_seal",
        "holds": "key",
        "contract": "BearerTicket",
        "shield": "senda-shield",
        "line": "senda_seal owns the PIN. Six digits open the token on this phone. The USDC still sits on a key. SendaShield reads the fund. A stolen picture can be guessed. This is not the confidential rail.",
    },
}


def protocol(kind: str) -> dict:
    row = _ROWS.get(kind)
    if not row:
        return {"ok": False, "reason": "kind"}
    return {"ok": True, "kind": kind, **row}


def main() -> None:
    try:
        body = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError:
        json.dump({"ok": False, "reason": "bad json"}, sys.stdout)
        return
    json.dump(protocol(str(body.get("kind") or "")), sys.stdout)


if __name__ == "__main__":
    main()
