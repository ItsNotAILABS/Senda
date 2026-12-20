"""A user is a wallet. Another wallet does not read it."""

import re

WALLET = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")
LANGS = {"en", "es"}


class DeskUser:
    def __init__(self, wallet: str, lang: str):
        self.wallet = wallet
        self.lang = lang


def open_user(wallet: str, lang: str) -> DeskUser:
    if not WALLET.match(wallet or ""):
        raise ValueError("Not a wallet.")
    return DeskUser(wallet, lang if lang in LANGS else "en")


def read_user(caller: str, row: DeskUser | None) -> DeskUser | None:
    if row is None or caller != row.wallet:
        return None
    return row
