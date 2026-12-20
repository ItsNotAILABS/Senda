import unittest

from senda_account.engine import address, profile


class Account(unittest.TestCase):
    def test_solana(self):
        row = address({"op": "address", "kind": "solana", "address": "So11111111111111111111111111111111111111112"})
        self.assertTrue(row["ok"])

    def test_refuses_a_key_shaped_blob(self):
        row = address({"op": "address", "address": "not an address"})
        self.assertFalse(row["ok"])

    def test_profile_keeps_three_stickers(self):
        row = profile({
            "op": "profile",
            "name": "  Alfredo  ",
            "badge": "/markets/cash.jpg",
            "stickers": ["/stickers/gm.svg", "/stickers/gg.svg", "/stickers/fire.svg", "/stickers/rocket.svg", "https://evil"],
        })
        self.assertEqual(row["name"], "Alfredo")
        self.assertEqual(len(row["stickers"]), 3)
        self.assertNotIn("https://evil", row["stickers"])


if __name__ == "__main__":
    unittest.main()
