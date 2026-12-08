import unittest

from senda.agent_bill import Chain, bill_body, checkpoint_due, entry_hash


class AgentBillTest(unittest.TestCase):
    def test_shared_vector(self):
        body = bill_body("platform", "Desk", "pay", "100000", "/agents")
        first = entry_hash(1, "0" * 128, body)
        second = entry_hash(1, "0" * 128, body)
        self.assertEqual(
            first,
            "8b21ac7c5e83da745ed3121518900c5dc6cb5edb657fa69561ecb6767e2d72abe078478dab98ff38e701a34b208aa8078c4e432c1572bf5bed07b675fd3cc5a9",
        )
        self.assertEqual(len(first), 128)
        self.assertNotEqual(first, entry_hash(2, "0" * 128, body))

    def test_chain_links_and_the_hundredth_is_a_checkpoint(self):
        book = Chain()
        first = book.append(bill_body("third-party", "Outside", "pay", "100000", "/agents"))
        second = book.append(bill_body("platform", "Desk", "pay", "100000", "/agents", "sig"))
        self.assertEqual(second["prev"], first["hash"])
        self.assertFalse(checkpoint_due(99))
        self.assertTrue(checkpoint_due(100))

    def test_a_bad_link_is_refused(self):
        with self.assertRaises(ValueError):
            entry_hash(1, "00", "body")


if __name__ == "__main__":
    unittest.main()
