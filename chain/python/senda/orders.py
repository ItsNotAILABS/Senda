"""Which orders ask the wallet once. A second ask is refused."""

ONCE = ("market", "limit", "stop", "twap", "stock")

# A rail we can place on now, and rails that stay off this ticket.
RAILS = (
    ("jupiter-swap", "market", "live"),
    ("jupiter-trigger", "limit", "live"),
    ("jupiter-trigger", "stop", "live"),
    ("jupiter-recurring", "twap", "live"),
    ("dflow", "market", "live"),
    ("drift", "perp", "later"),
    ("phoenix", "book", "later"),
    ("moneygram", "cash", "later"),
)


class OrderBlocked(Exception):
    pass


def second_ask(kind: str) -> None:
    if kind in ONCE:
        raise OrderBlocked(
            f"A {kind} order already has its signature. The venue fills it. The wallet is not asked again."
        )
    raise OrderBlocked("That order is not on this ticket. Nothing was signed.")
