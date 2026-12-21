"""How much SOL a bearer must hold before anyone is handed the code.

The amount they chose is not in this number. It goes in whole. This is the
engine that sits beside it: one token account, the code's own rent, and the
fee. 0.0016 SOL covers that at the current Solana floor. If the floor rises,
the engine rises with it.
"""

from __future__ import annotations

import json
import sys

ENGINE = 1_600_000


def cover(token_rent: int, system_rent: int, fee: int = 10_000, tokens: int = 1) -> int:
    n = max(1, int(tokens))
    floor = n * int(token_rent) + int(system_rent) + int(fee)
    return max(ENGINE, floor)


def main() -> None:
    raw = sys.stdin.read() or "{}"
    body = json.loads(raw)
    lamports = cover(
        int(body.get("tokenRent") or 2_039_280),
        int(body.get("systemRent") or 890_880),
        int(body.get("fee") or 10_000),
        int(body.get("tokens") or 1),
    )
    json.dump({"ok": True, "lamports": lamports, "sol": lamports / 1_000_000_000}, sys.stdout)


if __name__ == "__main__":
    main()
