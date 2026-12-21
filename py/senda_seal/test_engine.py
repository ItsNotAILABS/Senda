"""A wrong PIN returns nothing. The veil key is not inside the picture."""

from senda_seal.engine import line_join, line_split, open_vault, open_veil, seal_vault, seal_veil


def test_vault_pin() -> None:
    secret = b"k" * 64
    sealed = seal_vault(secret, "123456")
    assert sealed["ok"] is True
    assert sealed["blob"].startswith("vt1.")
    assert b"k" * 64 not in sealed["blob"].encode()
    assert open_vault(sealed["blob"], "000000")["ok"] is False
    opened = open_vault(sealed["blob"], "123456")
    assert opened["ok"] is True
    assert opened["secret"]


def test_veil_splits_the_key() -> None:
    secret = bytes(range(64))
    sealed = seal_veil(secret)
    assert sealed["ok"] is True
    assert sealed["key"] not in sealed["blob"]
    assert open_veil(sealed["blob"], "aaaa")["ok"] is False
    assert open_veil(sealed["blob"], sealed["key"])["ok"] is True


def test_short_pin_refused() -> None:
    assert seal_vault(b"k" * 64, "1234")["ok"] is False


def test_two_of_three_opens_and_one_share_does_not() -> None:
    secret = bytes(range(64))
    coeff = bytes((i * 7 + 3) & 255 for i in range(64))
    opened = line_split(secret, coeff)
    assert opened["ok"] is True
    assert opened["wallet"].startswith("w1.")
    from senda_seal.engine import b64d, b64e
    assert secret not in b64d(opened["wallet"][3:])
    pairs = (
        (opened["wallet"], opened["pocket"]),
        (opened["pocket"], opened["paper"]),
        (opened["paper"], opened["wallet"]),
    )
    for left, right in pairs:
        got = line_join(left, right)
        assert got["ok"] is True
        assert got["secret"] == b64e(secret)
    assert line_join(opened["wallet"], opened["wallet"])["ok"] is False
    assert line_join(opened["pocket"], "nope")["ok"] is False


if __name__ == "__main__":
    test_vault_pin()
    test_veil_splits_the_key()
    test_short_pin_refused()
    test_two_of_three_opens_and_one_share_does_not()
    print("seal ok")
