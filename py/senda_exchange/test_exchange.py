import copy
import json
import unittest
from pathlib import Path
from . import check_artifact, signing_bytes, verify_exchange

VECTOR = json.loads((Path(__file__).resolve().parents[2] / "scripts/fixtures/sxp-v1.json").read_text())


class TestServiceExchange(unittest.TestCase):
    def test_javascript_wire_vectors_and_signatures(self):
        packet, expected = VECTOR["packet"], VECTOR["expected"]
        for phase, envelope in packet.items():
            self.assertEqual(signing_bytes(phase, envelope["message"]).hex(), expected["byteHex"][phase])
        receipt = verify_exchange(packet, tenant="tenant-1", now=VECTOR["now"])
        for field in ("offerId", "acceptanceId", "deliveryId", "decisionId"):
            self.assertEqual(receipt[field], expected[field])
        self.assertEqual(receipt["payment"]["reference"], expected["reference"])
        self.assertEqual(receipt["stage"], "client-accepted")
        self.assertTrue(check_artifact(b"output", receipt["commitments"]["outputSha256"]))
        self.assertFalse(check_artifact(b"tampered", receipt["commitments"]["outputSha256"]))
        self.assertFalse(receipt["financialExecution"])

    def test_wrong_tenant_and_keys_rejected(self):
        with self.assertRaisesRegex(ValueError, "SXP_CONTEXT_MISMATCH"):
            verify_exchange(VECTOR["packet"], tenant="other", now=VECTOR["now"])
        with self.assertRaisesRegex(ValueError, "SXP_CONTEXT_MISMATCH"):
            verify_exchange(VECTOR["packet"], tenant="tenant-1", buyer="wrong", now=VECTOR["now"])

    def test_mutated_terms_and_skipped_acceptance_rejected(self):
        p = copy.deepcopy(VECTOR["packet"])
        p["offer"]["message"]["priceCents"] += 1
        with self.assertRaisesRegex(ValueError, "SXP_BAD_SIGNATURE"):
            verify_exchange(p, tenant="tenant-1", now=VECTOR["now"])
        p = copy.deepcopy(VECTOR["packet"])
        p["acceptance"] = None
        with self.assertRaisesRegex(ValueError, "SXP_MISSING_ACCEPTANCE"):
            verify_exchange(p, tenant="tenant-1", now=VECTOR["now"])

    def test_wire_rejects_strings_floats_and_boolean(self):
        for bad in (True, "125", 125.5, -1):
            p = copy.deepcopy(VECTOR["packet"])
            p["offer"]["message"]["priceCents"] = bad
            with self.assertRaisesRegex(ValueError, "SXP_INVALID_OFFER"):
                verify_exchange(p, tenant="tenant-1", now=VECTOR["now"])
        p = copy.deepcopy(VECTOR["packet"])
        p["offer"]["message"]["priceCents"] = 125.0
        self.assertEqual(signing_bytes("offer", p["offer"]["message"]).hex(), VECTOR["expected"]["byteHex"]["offer"])
        p["offer"]["message"]["tenant"] += "\n"
        with self.assertRaisesRegex(ValueError, "SXP_INVALID_OFFER"):
            signing_bytes("offer", p["offer"]["message"])


if __name__ == "__main__":
    unittest.main()
