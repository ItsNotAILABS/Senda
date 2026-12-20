import unittest

from senda_scan.engine import catalog, classify, gate, nft_collections, pools, rank, stake


class ScanTest(unittest.TestCase):
    def test_catalog_keeps_the_reads_that_are_not_built(self):
        ids = {row["id"] for row in catalog()["services"]}
        self.assertIn("chain.info", ids)
        self.assertIn("transaction.fees", ids)
        self.assertIn("token.price", ids)
        self.assertTrue(gate("token.price")["ready"])
        self.assertTrue(gate("token.holders")["ready"])
        self.assertTrue(gate("nft.collections")["ready"])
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

    def test_the_tape_ranks_volume_and_a_pool_keeps_its_volume(self):
        rows = [
            {"id": "Mint111111111111111111111111111111111111", "symbol": "AAA", "price": 2, "volume": 10, "liquidity": 5},
            {"id": "Mint222222222222222222222222222222222222", "symbol": "BBB", "price": 3, "volume": 40, "liquidity": 9},
        ]
        trending = rank(rows, "token.trending")
        self.assertEqual(trending["rows"][0]["symbol"], "BBB")
        self.assertTrue(gate("token.trending")["ready"])
        self.assertTrue(gate("market.volume")["ready"])
        booked = pools({"pools": [{"id": "pool", "dex": "meteora", "liquidity": 100, "volume24h": 25}]}, "Mint111111111111111111111111111111111111")
        self.assertEqual(booked["markets"][0]["volume"], 25)
        floors = nft_collections([{"name": "mad_lads", "body": {"floorPrice": 2_000_000_000, "listedCount": 4, "volume7d": 9_000_000_000}}])
        self.assertEqual(floors["collections"][0]["floor"], 2)
        held = stake([{"mint": "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", "amount": 1.5}], [])
        self.assertEqual(held["liquid"][0]["symbol"], "JitoSOL")


if __name__ == "__main__":
    unittest.main()
