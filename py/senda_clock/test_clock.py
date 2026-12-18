import unittest

from senda_clock.clock import FEE_NOTE, candles_from, gap_bps, propose


class ClockTest(unittest.TestCase):
    def test_a_bar_is_only_the_prints_we_stored(self):
        bars = candles_from(
            [
                {"ts": 120, "symbol": "SOL", "px": 10},
                {"ts": 130, "symbol": "SOL", "px": 14},
                {"ts": 150, "symbol": "SOL", "px": 11},
                {"ts": 200, "symbol": "SOL", "px": 9},
            ]
        )
        self.assertEqual(len(bars), 2)
        self.assertEqual(bars[0]["o"], 10)
        self.assertEqual(bars[0]["h"], 14)
        self.assertEqual(bars[0]["l"], 10)
        self.assertEqual(bars[0]["c"], 11)
        self.assertEqual(bars[0]["n"], 3)
        self.assertIsNone(bars[0]["v"])

    def test_a_stale_leg_is_not_a_proposal(self):
        left = {"symbol": "SOL", "px": 100, "ts": 0, "src": "jupiter"}
        right = {"symbol": "SOL", "px": 103, "ts": 1000, "src": "dexscreener"}
        row = propose(left, right, now=1000)
        assert row is not None
        self.assertTrue(row["stale"])
        self.assertEqual(row["act"], "none")
        self.assertFalse(row["signs"])

    def test_a_fresh_gap_is_only_a_proposal(self):
        left = {"symbol": "JUP", "px": 1, "ts": 1000, "src": "jupiter"}
        right = {"symbol": "JUP", "px": 1.01, "ts": 1000, "src": "dexscreener"}
        row = propose(left, right, now=1010)
        assert row is not None
        self.assertEqual(row["bps"], gap_bps(1, 1.01))
        self.assertEqual(row["act"], "propose")
        self.assertFalse(row["signs"])

    def test_a_missing_price_is_not_a_zero(self):
        self.assertIsNone(propose({"symbol": "SOL", "px": 1, "ts": 1, "src": "jupiter"}, None, now=1))
        self.assertIsNone(gap_bps(0, 10))

    def test_a_wild_gap_is_not_a_market(self):
        left = {"symbol": "JUP", "px": 1, "ts": 1000, "src": "jupiter"}
        right = {"symbol": "JUP", "px": 20, "ts": 1000, "src": "dexscreener"}
        row = propose(left, right, now=1010)
        assert row is not None
        self.assertEqual(row["act"], "none")
        self.assertFalse(row["signs"])
        self.assertIn("No fee was changed", FEE_NOTE)


if __name__ == "__main__":
    unittest.main()
