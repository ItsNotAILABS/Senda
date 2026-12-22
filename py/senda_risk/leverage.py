"""Admission for Jupiter increase requests; Jupiter remains the pricing and risk authority."""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
import re

MICRO = 1_000_000
COLLATERAL_MAX = 5_000
MAX_USD_MICRO = 2**53 - 1
REVIEW_MS = 30_000
ASSETS = ("SOL", "ETH", "BTC")
SIDES = ("long", "short")
BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def number(value):
    if type(value) in (int, float, str) and re.fullmatch(r"[0-9]{1,20}(?:\.[0-9]{1,12})?", str(value)):
        return Decimal(str(value))
    raise ValueError("A leverage amount is not a finite decimal.")


def public_key(value):
    if not isinstance(value, str) or not 32 <= len(value) <= 44:
        return False
    acc = 0
    for ch in value:
        idx = BASE58.find(ch)
        if idx < 0:
            return False
        acc = acc * 58 + idx
    zeros = len(value) - len(value.lstrip("1"))
    return zeros + (acc.bit_length() + 7) // 8 == 32


def raw_usd(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,16}", value):
        raise ValueError("Jupiter did not return a valid micro-dollar value.")
    raw = int(value)
    if raw > MAX_USD_MICRO:
        raise ValueError("Jupiter returned an out-of-range quote.")
    return Decimal(raw) / MICRO


def input_payload(intent):
    owner, asset, side = (intent.get(k) for k in ("owner", "asset", "side"))
    if not public_key(owner) or asset not in ASSETS or side not in SIDES:
        raise ValueError("Choose a supported SOL, ETH or BTC perp and a valid Solana wallet.")
    collateral, leverage = number(intent.get("collateral")), number(intent.get("leverage"))
    cap = intent.get("maxLeverage")
    if type(cap) is not int or cap not in (20, 50):
        raise ValueError("This leverage desk is not supported.")
    if not 10 <= collateral <= COLLATERAL_MAX or collateral * MICRO % 1 != 0:
        raise ValueError("Use $10 to $5,000 USDC with no more than six decimal places.")
    if not Decimal("1.1") <= leverage <= cap or leverage * 10 % 1 != 0:
        raise ValueError(f"Use 1.1× to {cap}× with one decimal place.")
    return {
        "walletAddress": owner, "asset": asset, "side": side, "inputToken": "USDC",
        "inputTokenAmount": str(int(collateral * MICRO)), "leverage": f"{leverage:.1f}",
        "maxSlippageBps": "100",
    }


def quote_review(intent, quote):
    payload = input_payload(intent)
    if not isinstance(quote, dict) or quote.get("side") != payload["side"]:
        raise ValueError("Jupiter did not return the requested side.")
    data = {target: raw_usd(quote.get(source)) for target, source in {
        "entry": "averagePriceUsd", "liq": "liquidationPriceUsd", "sizeUsd": "positionSizeUsd",
        "collateralUsd": "positionCollateralUsd", "feeUsd": "openFeeUsd",
    }.items()}
    leverage = number(quote.get("leverage"))
    if not 1 < leverage <= intent["maxLeverage"]:
        raise ValueError("Jupiter's quoted position exceeds this desk's leverage limits.")
    entry, liq = data["entry"], data["liq"]
    side = payload["side"]
    if not (entry > 0 and liq > 0 and (liq < entry if side == "long" else liq > entry)):
        raise ValueError("Jupiter did not return a liquidation price on the correct side of entry.")
    if data["collateralUsd"] <= 0 or data["sizeUsd"] <= 0 or data["feeUsd"] >= number(intent["collateral"]):
        raise ValueError("Jupiter returned inconsistent notional, collateral or open fees.")
    data["liquidationDistancePct"] = (100 * abs(entry - liq) / entry).quantize(Decimal(".0001"), rounding=ROUND_HALF_UP)
    return {**{k: float(v) for k, v in data.items()}, "leverage": float(leverage), "side": side, "reviewWindowMs": REVIEW_MS}


def leverage(body):
    intent = body.get("intent")
    try:
        if not isinstance(intent, dict):
            raise ValueError("Missing leverage intent.")
        if body.get("op") == "leverage_input":
            return {"ok": True, "payload": input_payload(intent)}
        if body.get("op") == "leverage_review":
            return {"ok": True, "quote": quote_review(intent, body.get("quote"))}
        raise ValueError("Unknown leverage operation.")
    except ValueError as exc:
        return {"ok": False, "error": str(exc)}
