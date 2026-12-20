import unittest

from senda_wallet.engine import admit, agent_price


class AdmitTest(unittest.TestCase):
    def test_legacy_one_signer(self):
        msg = bytes([1, 0, 1]) + b"\x00" * 80
        got = admit(msg.hex())
        self.assertTrue(got["ok"])
        self.assertEqual(got["kind"], "legacy")

    def test_v0_one_signer(self):
        msg = bytes([0x80, 1, 0, 1]) + b"\x00" * 80
        got = admit(msg.hex())
        self.assertTrue(got["ok"])
        self.assertEqual(got["kind"], "v0")

    def test_two_signers_refused(self):
        msg = bytes([2, 0, 1]) + b"\x00" * 80
        self.assertFalse(admit(msg.hex())["ok"])

    def test_short_refused(self):
        self.assertFalse(admit("00")["ok"])

    def test_agent_rate_is_two_bps(self):
        got = agent_price(100)
        self.assertTrue(got["ok"])
        self.assertEqual(got["bps"], 2)
        self.assertEqual(got["usd"], 0.02)


if __name__ == "__main__":
    unittest.main()
