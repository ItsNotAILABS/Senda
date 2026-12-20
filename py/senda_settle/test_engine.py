import io
import json
import sys
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from senda_settle.engine import main, settle, spend


def paid(**over):
    doc = {
        "id": "cs_test_1",
        "door": "grok-usdc",
        "cents": 1000,
        "confirmed": True,
        "seen": False,
    }
    doc.update(over)
    return doc


class EngineTest(unittest.TestCase):
    def test_unconfirmed_refuses(self):
        row = settle(paid(confirmed=False))
        self.assertEqual(row, {"ok": False, "reason": "not confirmed"})
        self.assertNotIn("opensCents", row)
        self.assertNotIn("receivedCents", row)

    def test_empty_cents_refuses(self):
        for cents in (0, -1, 1_000_000_01, None, 1.0, "1000"):
            row = settle(paid(cents=cents))
            self.assertEqual(row, {"ok": False, "reason": "empty"})

    def test_bool_cents_refuses(self):
        self.assertEqual(settle(paid(cents=True)), {"ok": False, "reason": "empty"})
        self.assertEqual(settle(paid(cents=False)), {"ok": False, "reason": "empty"})
        self.assertEqual(spend({"leftCents": 100, "cents": True}), {"ok": False, "reason": "empty"})

    def test_unknown_door_refuses(self):
        self.assertEqual(settle(paid(door="pay")), {"ok": False, "reason": "unknown door"})
        self.assertEqual(settle(paid(door="agent-send")), {"ok": False, "reason": "unknown door"})

    def test_replay_does_not_double(self):
        first = settle(paid(door="grok-card", cents=1000))
        again = settle(paid(door="grok-card", cents=1000, seen=True))
        self.assertEqual(first["applied"], True)
        self.assertEqual(first["opensCents"], 1000)
        self.assertEqual(first["receivedCents"], 1000)
        self.assertEqual(again, {"ok": True, "applied": False, "reason": "replay"})
        self.assertNotIn("opensCents", again)

    def test_grok_usdc(self):
        row = settle(paid(door="grok-usdc", cents=1000))
        self.assertEqual(
            row,
            {
                "ok": True,
                "applied": True,
                "destination": "Senda wallet",
                "opens": "grok",
                "opensCents": 1000,
                "receivedCents": 1000,
            },
        )

    def test_grok_card(self):
        row = settle(paid(id="cs_card", door="grok-card", cents=1000))
        self.assertEqual(
            row,
            {
                "ok": True,
                "applied": True,
                "destination": "stripe",
                "opens": "grok",
                "opensCents": 1000,
                "receivedCents": 1000,
            },
        )

    def test_fund_card(self):
        row = settle(paid(id="cs_fund", door="fund-card", cents=2500))
        self.assertEqual(
            row,
            {
                "ok": True,
                "applied": True,
                "destination": "stripe",
                "opens": "stripe-only",
                "opensCents": 2500,
                "receivedCents": 2500,
            },
        )

    def test_card_form_same_cents_no_fee(self):
        row = settle(paid(id="cs_form", door="card-form", cents=1))
        self.assertEqual(row["destination"], "stripe")
        self.assertEqual(row["opens"], "stripe-only")
        self.assertEqual(row["opensCents"], row["receivedCents"])
        self.assertEqual(row["receivedCents"], 1)

    def test_spend_short(self):
        row = spend({"leftCents": 100, "cents": 250})
        self.assertEqual(row, {"ok": False, "reason": "short", "leftCents": 100})

    def test_spend_does_not_set_cash_moved(self):
        row = spend({"leftCents": 1000, "cents": 250})
        self.assertEqual(row, {"ok": True, "leftCents": 750, "cashMoved": False})
        self.assertIs(row["cashMoved"], False)

    def test_main_spend_and_bad_json(self):
        buf = io.StringIO()
        with patch("sys.stdin", io.StringIO('{"leftCents": 100, "cents": 40}')):
            with redirect_stdout(buf):
                main()
        self.assertEqual(json.loads(buf.getvalue()), {"ok": True, "leftCents": 60, "cashMoved": False})
        bad = io.StringIO()
        with patch("sys.stdin", io.StringIO("{")):
            with redirect_stdout(bad):
                main()
        self.assertEqual(json.loads(bad.getvalue()), {"ok": False, "reason": "bad json"})


if __name__ == "__main__":
    unittest.main()
