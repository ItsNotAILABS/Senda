import unittest

from senda.arena import ArenaRefused, accept_media, digest, path, swap_body


class ArenaTest(unittest.TestCase):
    def test_sha256_and_the_cap(self):
        blob = b"\x89PNG" + b"\x00" * 40
        self.assertEqual(len(digest(blob)), 64)
        self.assertEqual(accept_media(blob, "image/png", True), digest(blob))
        with self.assertRaises(ArenaRefused):
            accept_media(blob, "video/mp4", True)
        with self.assertRaises(ArenaRefused):
            accept_media(b"\x00" * (150 * 1024 + 1), "image/png", True)

    def test_swap_names_itself_and_the_path_stays_on_arena(self):
        body = swap_body("usd", "eth", 25, "ord-1")
        self.assertIn('"client_order_id":"ord-1"', body)
        self.assertIn('"from":"USD"', body)
        self.assertTrue(path("/markets").startswith("https://paper-arena.senda-ai.trade/api/v1/"))
        with self.assertRaises(ArenaRefused):
            path("../wallet")


if __name__ == "__main__":
    unittest.main()
