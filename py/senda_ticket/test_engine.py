import unittest
from pathlib import Path

from senda_ticket.engine import Book


class TicketTest(unittest.TestCase):
    def test_fresh_fund_pays_the_fee_then_the_first_claim_takes_the_rest(self):
        book = Book("house")
        book.mint("payer", "usdc", 1_000_000)
        opened = book.fund("t1", "usdc", 1_000_000, "payer")
        self.assertEqual(opened["fee"], 1_000)
        self.assertEqual(opened["ticket"], 999_000)
        self.assertLess(opened["steps"].index("create-fee"), opened["steps"].index("transfer-fee"))
        self.assertEqual(book.balances[("house", "usdc")], 1_000)
        self.assertEqual(book.balances[("contract", "usdc")], 999_000)
        first = book.claim("t1", "alice")
        self.assertEqual(first["face"], "final")
        self.assertEqual(book.balances[("alice", "usdc")], 999_000)
        second = book.claim("t1", "bob")
        self.assertEqual(second["face"], "claimed")
        self.assertEqual(second["claimer"], "alice")
        self.assertFalse(second["again"])
        self.assertEqual(book.balances.get(("bob", "usdc"), 0), 0)
        self.assertEqual(book.balances[("alice", "usdc")], 999_000)

    def test_nine_thousand_atoms_still_opens_the_fee(self):
        book = Book("house")
        book.mint("payer", "mint", 9_999)
        opened = book.fund("t2", "mint", 9_999, "payer")
        self.assertEqual(opened["fee"], 9)
        self.assertEqual(book.balances[("house", "mint")], 9)
        self.assertEqual(book.balances[("contract", "mint")], 9_990)

    def test_the_solidity_contract_is_the_same_cut(self):
        text = (Path(__file__).resolve().parents[2] / "chain/solidity/BearerTicket.sol").read_text()
        self.assertIn("uint256 public constant FEE_BPS = 10;", text)
        self.assertIn("(raw * FEE_BPS) / 10_000", text)
        self.assertIn("if (!row.open) revert Taken();", text)


if __name__ == "__main__":
    unittest.main()
