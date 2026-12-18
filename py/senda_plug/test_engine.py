import io
import json
import unittest
from contextlib import redirect_stdout

from py.senda_plug.engine import armed, main, session_door


class PlugEngine(unittest.TestCase):
    def test_usdc_armed_with_secret_false(self):
        self.assertEqual(
            armed({"door": "grok-usdc", "secret": False}),
            {"ok": True, "armed": True, "plug": "none"},
        )

    def test_missing_secret_does_not_disarm_usdc(self):
        self.assertEqual(
            armed({"door": "grok-usdc"}),
            {"ok": True, "armed": True, "plug": "none"},
        )

    def test_grok_card_disarmed_without_secret(self):
        self.assertEqual(
            armed({"door": "grok-card"}),
            {"ok": True, "armed": False, "plug": "stripe"},
        )
        self.assertEqual(
            armed({"door": "grok-card", "secret": False}),
            {"ok": True, "armed": False, "plug": "stripe"},
        )

    def test_grok_card_armed_with_secret(self):
        out = armed({"door": "grok-card", "secret": True})
        self.assertEqual(out, {"ok": True, "armed": True, "plug": "stripe"})
        self.assertNotIn("secret", out)

    def test_desk_fee_needs_fee_account(self):
        self.assertEqual(
            armed({"door": "desk-fee"}),
            {"ok": True, "armed": False, "plug": "fee-account"},
        )
        self.assertEqual(
            armed({"door": "desk-fee", "feeAccount": False}),
            {"ok": True, "armed": False, "plug": "fee-account"},
        )
        self.assertEqual(
            armed({"door": "desk-fee", "feeAccount": "fee-account-set"}),
            {"ok": True, "armed": True, "plug": "fee-account"},
        )

    def test_house_out_never_needs_the_secret(self):
        self.assertEqual(
            armed({"door": "house-out", "secret": False}),
            {"ok": True, "armed": True, "plug": "none"},
        )

    def test_unknown_door(self):
        self.assertEqual(armed({"door": "invest"}), {"ok": False, "reason": "unknown door"})
        self.assertEqual(armed({}), {"ok": False, "reason": "unknown door"})

    def test_unpaid_session_refused(self):
        self.assertEqual(
            session_door({"paid": False, "desk": "model", "cents": 1000}),
            {"ok": False, "reason": "not paid"},
        )
        self.assertEqual(
            session_door({"desk": "model", "cents": 1000}),
            {"ok": False, "reason": "not paid"},
        )

    def test_model_desk_maps_to_grok_card(self):
        self.assertEqual(
            session_door({"paid": True, "desk": "model", "cents": 1000}),
            {"ok": True, "door": "grok-card", "cents": 1000, "lands": "stripe"},
        )

    def test_fund_maps_to_fund_card(self):
        self.assertEqual(
            session_door({"paid": True, "desk": "fund", "cents": 2500}),
            {"ok": True, "door": "fund-card", "cents": 2500, "lands": "stripe"},
        )

    def test_card_and_blank_desk_map_to_card_form(self):
        for desk in ("card", ""):
            self.assertEqual(
                session_door({"paid": True, "desk": desk, "cents": 1}),
                {"ok": True, "door": "card-form", "cents": 1, "lands": "stripe"},
            )

    def test_unknown_desk_refused(self):
        self.assertEqual(
            session_door({"paid": True, "desk": "markets", "cents": 100}),
            {"ok": False, "reason": "unknown desk"},
        )

    def test_empty_or_bool_cents_refused(self):
        self.assertEqual(
            session_door({"paid": True, "desk": "model", "cents": 0}),
            {"ok": False, "reason": "empty"},
        )
        self.assertEqual(
            session_door({"paid": True, "desk": "model", "cents": True}),
            {"ok": False, "reason": "empty"},
        )
        self.assertEqual(
            session_door({"paid": True, "desk": "fund", "cents": 1.5}),
            {"ok": False, "reason": "empty"},
        )

    def test_main_routes_desk_or_armed_and_rejects_bad_json(self):
        def run(raw: str) -> dict:
            buf = io.StringIO()
            with redirect_stdout(buf):
                main_with(raw)
            return json.loads(buf.getvalue())

        self.assertEqual(run("{"), {"ok": False, "reason": "bad json"})
        self.assertEqual(
            run('{"door":"grok-usdc","secret":false}'),
            {"ok": True, "armed": True, "plug": "none"},
        )
        self.assertEqual(
            run('{"paid":true,"desk":"model","cents":500}'),
            {"ok": True, "door": "grok-card", "cents": 500, "lands": "stripe"},
        )
        self.assertNotIn("secret", run('{"door":"grok-card","secret":true}'))


def main_with(raw: str) -> None:
    import sys

    old = sys.stdin
    sys.stdin = io.StringIO(raw)
    try:
        main()
    finally:
        sys.stdin = old


if __name__ == "__main__":
    unittest.main()
