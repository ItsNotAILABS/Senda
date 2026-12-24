import unittest

from senda.agent_bill import Chain, atoms_from_usd, bill, b58decode, checkpoint_due, entry_hash, read_bill, verify_chain

MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
VECTOR = "ec82887b416463d9fbca755ebf5dc90a8b97cb6fee8cd9ed08fa1f90baa5442b5ed732824c2c13007298b3b4f4d69de746a45e81d8d44b7ed634d0ca4ecd1a69"


class AgentBillV1Test(unittest.TestCase):
    def test_cents_and_the_mint(self):
        self.assertEqual(atoms_from_usd("1.00"), "1000000")
        self.assertEqual(atoms_from_usd("0.10"), "100000")
        self.assertEqual(atoms_from_usd("100"), "100000000")
        with self.assertRaises(ValueError):
            atoms_from_usd("100.01")
        self.assertEqual(len(b58decode(MINT)), 32)

    def test_the_official_bill_hashes_with_the_other_languages(self):
        body = bill("platform", "Desk", MINT, "1000000", "/agents")
        self.assertEqual(read_bill(body)["amount"], "1000000")
        self.assertEqual(entry_hash(1, "0" * 128, body), VECTOR)
        with self.assertRaises(ValueError):
            bill("nope", "Desk", MINT, "1000000", "/agents")
        with self.assertRaises(ValueError):
            bill("platform", "Desk", "pay", "1000000", "/agents")

    def test_a_broken_link_is_refused(self):
        book = Chain()
        first = book.append(bill("platform", "Desk", MINT, "1000000", "/agents"))
        second = book.append(bill("third-party", "Outside", MINT, "100000", "/agents"))
        self.assertEqual(second["prev"], first["hash"])
        verify_chain(book.rows)
        broken = dict(second)
        broken["prev"] = "1" * 128
        with self.assertRaises(ValueError):
            verify_chain([first, broken])
        self.assertFalse(checkpoint_due(99))
        self.assertTrue(checkpoint_due(100))


    def test_v2_hex_transaction_id(self) -> None:
        v2_id = "5f2cd2917fcbff4177e1970cf04a92125f3ec9ca4cdccc0016154022ed56c2dc"
        body = bill("platform", "Desk", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "1000000", "/agents", v2_id)
        parsed = read_bill(body)
        self.assertEqual(parsed["transaction"], v2_id)
        with self.assertRaises(ValueError):
            bill("platform", "Desk", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "1000000", "/agents", v2_id.upper())


if __name__ == "__main__":
    unittest.main()
