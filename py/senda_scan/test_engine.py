import unittest

from senda_scan.engine import catalog, classify, gate


class ScanTest(unittest.TestCase):
    def test_catalog_keeps_the_reads_that_are_not_built(self):
        ids = {row["id"] for row in catalog()["services"]}
        self.assertIn("chain.info", ids)
        self.assertIn("transaction.fees", ids)
        self.assertIn("token.price", ids)
        self.assertFalse(gate("token.price")["ready"])
        self.assertTrue(gate("token.holders")["ready"])
        self.assertFalse(gate("missing.read")["ok"])

    def test_a_swap_is_a_token_in_and_a_token_out(self):
        owner = "Owner11111111111111111111111111111111111"
        mint = "Mint111111111111111111111111111111111111"
        usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
        tx = {
            "transaction": {"message": {"accountKeys": [{"pubkey": owner, "signer": True}]}},
            "meta": {
                "fee": 5000,
                "preTokenBalances": [
                    {"owner": owner, "mint": usdc, "uiTokenAmount": {"uiAmount": 10}},
                    {"owner": owner, "mint": mint, "uiTokenAmount": {"uiAmount": 0}},
                ],
                "postTokenBalances": [
                    {"owner": owner, "mint": usdc, "uiTokenAmount": {"uiAmount": 9}},
                    {"owner": owner, "mint": mint, "uiTokenAmount": {"uiAmount": 4}},
                ],
            },
        }
        out = classify(tx)
        self.assertEqual(out["kind"], "swap")
        self.assertEqual(out["receivedMint"], mint)
        self.assertEqual(out["feeSol"], 0.000005)


if __name__ == "__main__":
    unittest.main()
