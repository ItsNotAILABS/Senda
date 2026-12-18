import unittest

from senda_bear.engine import claim, claim_dest, split_fund, witness


class BearTest(unittest.TestCase):
    def test_fresh_mint_opens_the_fee_account_first(self):
        row = split_fund(1_000_000)
        self.assertEqual(row["fee"], 1_000)
        self.assertEqual(row["ticket"] + row["fee"], 1_000_000)
        self.assertLess(row["steps"].index("create-fee"), row["steps"].index("transfer-fee"))

    def test_nine_thousand_is_nine_atoms_not_zero(self):
        row = split_fund(9_999)
        self.assertEqual(row["fee"], 9)
        self.assertEqual(row["ticket"], 9_990)
        self.assertLess(row["steps"].index("create-fee"), row["steps"].index("transfer-fee"))
        dust = split_fund(999)
        self.assertEqual(dust["fee"], 0)
        self.assertNotIn("create-fee", dust["steps"])
        self.assertNotIn("transfer-fee", dust["steps"])

    def test_a_slow_status_does_not_say_it_failed(self):
        self.assertEqual(witness(None, False, False)["face"], "confirming")
        self.assertEqual(witness("processed", False, True)["face"], "confirming")
        self.assertEqual(witness("finalized", False, True)["face"], "final")
        self.assertEqual(witness("confirmed", True, True)["face"], "failed")

    def test_a_second_claim_is_the_claimed_face(self):
        first = claim(True, "")
        self.assertEqual(first["face"], "open")
        second = claim(False, "7uwWCe")
        self.assertEqual(second["face"], "claimed")
        self.assertFalse(second["again"])
        stalled = claim(False, "")
        self.assertIn("Retry the read", stalled["line"])
        self.assertNotIn("open the link", stalled["line"])

    def test_a_fee_gain_is_not_a_claim(self):
        bearer = "Bear"
        house = "House"
        who = "User"
        fund = {
            "meta": {
                "preTokenBalances": [],
                "postTokenBalances": [
                    {"owner": bearer, "uiTokenAmount": {"amount": "999000"}},
                    {"owner": house, "uiTokenAmount": {"amount": "1000"}},
                ],
            }
        }
        self.assertEqual(claim_dest(fund, bearer), "")
        paid = {
            "meta": {
                "preTokenBalances": [{"owner": bearer, "uiTokenAmount": {"amount": "999000"}}],
                "postTokenBalances": [{"owner": who, "uiTokenAmount": {"amount": "999000"}}],
            }
        }
        self.assertEqual(claim_dest(paid, bearer), who)


if __name__ == "__main__":
    unittest.main()
