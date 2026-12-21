import unittest

from senda_agg.engine import face, faces


class FaceTest(unittest.TestCase):
    def test_processed_without_a_body_stays_processing(self):
        got = face([{"status": "processed", "err": False, "landed": False}])
        self.assertEqual(got["status"], "processing")

    def test_processed_with_a_body_is_confirmed(self):
        got = face([
            {"status": "processed", "err": False, "landed": False},
            {"status": "processed", "err": False, "landed": True},
        ])
        self.assertEqual(got["status"], "confirmed")

    def test_finalized_beats_processed(self):
        got = face([
            {"status": "processed", "err": False, "landed": False},
            {"status": "finalized", "err": False, "landed": True},
        ])
        self.assertEqual(got["status"], "finalized")

    def test_an_error_wins(self):
        got = face([
            {"status": "confirmed", "err": False, "landed": True},
            {"status": "processed", "err": True, "landed": False},
        ])
        self.assertEqual(got["status"], "failed")

    def test_silence_is_not_a_confirmation(self):
        got = face([{"status": "", "err": False, "landed": False}])
        self.assertEqual(got["status"], "unverified")

    def test_groups(self):
        sig = "5" * 87
        got = faces([{"signature": sig, "rows": [{"status": "processed", "err": False, "landed": True}]}])
        self.assertTrue(got["ok"])
        self.assertEqual(got["rows"][0]["status"], "confirmed")


if __name__ == "__main__":
    unittest.main()
