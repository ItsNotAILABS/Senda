import unittest

from py.senda_route.engine import law, list_note, pick, refuse_only


class RouteTest(unittest.TestCase):
    def test_law_asks_five_venues_and_does_not_sign(self):
        got = law()
        self.assertTrue(got["ok"])
        self.assertFalse(got["signs"])
        self.assertIsNone(got["only"])
        self.assertEqual(
            got["venues"],
            ["Jupiter", "Jupiter Ultra", "Meta-aggregator", "Raydium", "DFlow"],
        )
        self.assertEqual(len(got["venues"]), 5)
        self.assertEqual(
            got["line"],
            "The buy asks Jupiter, Ultra, the meta-aggregator, Raydium, and DFlow. Phantom signs the best.",
        )

    def test_blank_only_is_not_one_venue(self):
        for only in (None, "", "  "):
            self.assertEqual(refuse_only(only), {"ok": True, "only": None})

    def test_one_named_venue_is_refused(self):
        got = refuse_only("Jupiter")
        self.assertEqual(got, {"ok": False, "reason": "one venue"})
        self.assertNotIn("venues", got)
        self.assertFalse(got["ok"])

    def test_pick_takes_the_best_fill_inside_one_percent(self):
        got = pick(
            [
                {"venue": "Jupiter", "out": "100", "impact": 0.4, "floor": "90"},
                {"venue": "Raydium", "out": "140", "impact": 0.2, "floor": "130"},
                {"venue": "DFlow", "out": "50", "impact": 2.5},
                {"venue": "Somewhere", "out": "999999", "impact": 0},
            ]
        )
        self.assertTrue(got["ok"])
        self.assertFalse(got["signs"])
        self.assertEqual(got["best"]["venue"], "Raydium")
        self.assertEqual(got["best"]["out"], 140)
        self.assertEqual(got["asked"], ["Jupiter", "Raydium", "DFlow"])
        self.assertEqual(len(got["venues"]), 5)

    def test_a_quiet_jupiter_does_not_drop_another_fill(self):
        got = pick(
            [
                {"venue": "Jupiter", "out": "0", "busy": True},
                {"venue": "DFlow", "out": "80", "impact": 0.1, "floor": "70"},
            ]
        )
        self.assertTrue(got["ok"])
        self.assertEqual(got["best"]["venue"], "DFlow")
        self.assertNotEqual(got.get("reason"), "one venue")

    def test_no_fill_is_not_called_jupiter(self):
        quiet = pick(
            [
                {"venue": "Jupiter", "out": "0", "impact": 0},
                {"venue": "Raydium", "out": "10", "impact": 4},
                {"venue": "DFlow", "out": "0", "impact": 0},
            ]
        )
        self.assertFalse(quiet["ok"])
        self.assertEqual(quiet["reason"], "none")
        self.assertNotIn("best", quiet)
        busy = pick([{"venue": "Jupiter", "busy": True}, {"venue": "Raydium", "out": "0"}])
        self.assertEqual(busy["reason"], "busy")
        empty = pick([])
        self.assertEqual(empty["reason"], "no quotes")

    def test_list_note_does_not_make_jupiter_the_book(self):
        said = list_note(4)
        self.assertIn("Jupiter, Raydium, and DFlow", said["line"])
        self.assertIn("Ultra", said["line"])
        self.assertNotIn("would not fill", said["line"])
        self.assertNotIn("only", said["line"].lower())
        self.assertIn("wallet", list_note(0)["line"])


if __name__ == "__main__":
    unittest.main()
