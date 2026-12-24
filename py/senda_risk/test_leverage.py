from copy import deepcopy
import unittest

from senda_risk.engine import review


INTENT = dict(owner="So11111111111111111111111111111111111111112", asset="SOL", side="long",
              collateral=50.123456, leverage=5, maxLeverage=20)
QUOTE = dict(averagePriceUsd="100000000", liquidationPriceUsd="82000000", positionSizeUsd="250000000",
             positionCollateralUsd="50000000", openFeeUsd="150000", leverage="5.02", side="long")


def ask(op="leverage_review", intent=None, quote=None):
    return review(dict(op=op, intent=INTENT if intent is None else intent, quote=QUOTE if quote is None else quote))


class LeverageTest(unittest.TestCase):
    def test_micro_dollars_and_actual_effective_leverage(self):
        self.assertEqual(ask("leverage_input")["payload"]["inputTokenAmount"], "50123456")
        self.assertEqual(ask("leverage_input")["payload"]["leverage"], "5.0")
        self.assertEqual(ask()["quote"], dict(entry=100., liq=82., feeUsd=.15, collateralUsd=50., sizeUsd=250.,
                                             side="long", leverage=5.02, liquidationDistancePct=18., reviewWindowMs=30_000))

    def test_short_liquidation_is_above_entry(self):
        q = dict(QUOTE, side="short", liquidationPriceUsd="118000000")
        self.assertEqual(ask(intent=dict(INTENT, side="short"), quote=q)["quote"]["liquidationDistancePct"], 18.)
        self.assertFalse(ask(intent=dict(INTENT, side="short"), quote=dict(q, liquidationPriceUsd="82000000"))["ok"])

    def test_every_required_financial_field_missing_fails(self):
        for key in QUOTE:
            with self.subTest(key=key):
                q = deepcopy(QUOTE)
                del q[key]
                self.assertFalse(ask(quote=q)["ok"])

    def test_invalid_or_conflicting_fields_fail(self):
        for field, val in (
            ("side", "short"), ("leverage", "20.01"), ("averagePriceUsd", "0"), ("liquidationPriceUsd", "101000000"),
            ("positionSizeUsd", "-100"), ("positionSizeUsd", "9007199254740992"), ("positionCollateralUsd", "NaN"),
            ("openFeeUsd", None), ("openFeeUsd", "51000000"), ("openFeeUsd", "1e6"),
        ):
            with self.subTest(field=field, value=val):
                self.assertFalse(ask(quote=dict(QUOTE, **{field: val}))["ok"])
        self.assertEqual(ask(quote=dict(QUOTE, openFeeUsd="0"))["quote"]["feeUsd"], 0)

    def test_invalid_owner_asset_collateral_and_leverage(self):
        for field, val in (
            ("owner", "0"*32), ("owner", "z"*44), ("asset", "DOGE"), ("collateral", True),
            ("collateral", float("inf")), ("collateral", 10.1234567), ("collateral", 9.999999),
            ("collateral", 5000.000001), ("leverage", 5.12), ("leverage", 20.1), ("maxLeverage", 250),
        ):
            with self.subTest(field=field, value=val):
                self.assertFalse(ask("leverage_input", intent=dict(INTENT, **{field: val}))["ok"])
        self.assertEqual(ask("leverage_input", intent=dict(INTENT, leverage=50, maxLeverage=50))["payload"]["leverage"], "50.0")

    def test_original_spot_drawdown_path_unchanged(self):
        self.assertIn("stopped", review(dict(side="buy", usd=100, cap=100, series=[100,80]))["blocked"])
        self.assertEqual(review(dict(side="sell", usd=100, cap=75, series=[100,80]))["usd"], 75)
