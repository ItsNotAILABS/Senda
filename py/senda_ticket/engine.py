"""First claim wins. The fee is the same 10 bps cut as BearerTicket.fund. No second fee."""

from __future__ import annotations

from senda_bear.engine import split_fund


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
