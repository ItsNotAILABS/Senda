"""Pure clock. Prices in, candles and proposals out. No keys and no signatures."""

from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STORE = ROOT / "data" / "clock"
PORT = 8766
BUCKET = 60
STALE_SEC = 90
GAP_BPS = 25
KEEP = 4000

# A short public lane. Not the whole book. The sampler can walk these while no phone is open.
LANES = (
    ("SOL", "So11111111111111111111111111111111111111112"),
    ("USDC", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
    ("USDT", "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"),
    ("JUP", "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"),
)

FEE_NOTE = (
    "No fee was changed. A new bps needs a recorded fill or the program constant that charged it. "
    "Desk bps stay where they already are."
)


def gap_bps(left: float, right: float) -> int | None:
    if not (left > 0 and right > 0):
        return None
    return int(round((right - left) / left * 10_000))


def candles_from(samples: list[dict], bucket: int = BUCKET) -> list[dict]:
    """One-minute bars from our own prints. Volume stays absent. The price feed has no size."""
    groups: dict[tuple[str, int], list[float]] = {}
    for row in samples:
        px = row.get("px")
        ts = row.get("ts")
        symbol = row.get("symbol")
        src = row.get("src")
        if src not in (None, "jupiter"):
            continue
        if not isinstance(px, (int, float)) or not px > 0:
            continue
        if not isinstance(ts, (int, float)) or not isinstance(symbol, str):
            continue
        key = (symbol, int(ts) // bucket * bucket)
        groups.setdefault(key, []).append(float(px))
    out = []
    for (symbol, start), prices in sorted(groups.items(), key=lambda item: (item[0][0], item[0][1])):
        out.append(
            {
                "symbol": symbol,
                "t": start,
                "o": prices[0],
                "h": max(prices),
                "l": min(prices),
                "c": prices[-1],
                "n": len(prices),
                "v": None,
            }
        )
    return out


def propose(left: dict | None, right: dict | None, now: float) -> dict | None:
    """A candidate. Stale legs are marked. Nothing here sends a transaction."""
    if not left or not right:
        return None
    symbol = left.get("symbol") or right.get("symbol")
    bps = gap_bps(float(left.get("px") or 0), float(right.get("px") or 0))
    if bps is None or not symbol:
        return None
    ages = []
    for leg in (left, right):
        ts = leg.get("ts")
        ages.append(None if not isinstance(ts, (int, float)) else now - float(ts))
    stale = any(age is None or age > STALE_SEC for age in ages)
    wide = abs(bps) >= GAP_BPS
    absurd = abs(bps) > 200
    return {
        "symbol": symbol,
        "bps": bps,
        "stale": stale,
        "left": left.get("src"),
        "right": right.get("src"),
        "act": "none" if stale or not wide or absurd else "propose",
        "why": "The two prices are too far apart to be the same market." if absurd else "",
        "signs": False,
    }


def read_json(url: str, timeout: float = 8) -> dict | list | None:
    try:
        req = urllib.request.Request(url, headers={"accept": "application/json", "user-agent": "SendaClock"})
        with urllib.request.urlopen(req, timeout=timeout) as res:
            body = json.loads(res.read().decode("utf-8"))
        return body if isinstance(body, (dict, list)) else None
    except Exception:
        return None


def jupiter(ids: list[str]) -> dict[str, float]:
    body = read_json("https://lite-api.jup.ag/price/v3?ids=" + ",".join(ids))
    out: dict[str, float] = {}
    if not isinstance(body, dict):
        return out
    for mint, row in body.items():
        if isinstance(row, dict) and isinstance(row.get("usdPrice"), (int, float)) and row["usdPrice"] > 0:
            out[mint] = float(row["usdPrice"])
    return out


def dexscreener(mint: str) -> float | None:
    body = read_json(f"https://api.dexscreener.com/latest/dex/tokens/{mint}")
    pairs = body.get("pairs") if isinstance(body, dict) else None
    if not isinstance(pairs, list):
        return None
    sol = [
        p
        for p in pairs
        if isinstance(p, dict)
        and p.get("chainId") == "solana"
        and (p.get("baseToken") or {}).get("address") == mint
        and float((p.get("liquidity") or {}).get("usd") or 0) >= 10_000
    ]
    sol.sort(key=lambda p: float((p.get("liquidity") or {}).get("usd") or 0), reverse=True)
    if not sol:
        return None
    try:
        px = float(sol[0].get("priceUsd") or 0)
    except (TypeError, ValueError):
        return None
    return px if px > 0 else None


class Book:
    def __init__(self, path: Path = STORE) -> None:
        self.path = path
        self.samples: list[dict] = []
        self.candidates: list[dict] = []
        self.last_error = ""
        self.path.mkdir(parents=True, exist_ok=True)
        self._load()

    def _load(self) -> None:
        file = self.path / "samples.jsonl"
        if not file.exists():
            return
        rows = []
        for line in file.read_text(encoding="utf-8").splitlines()[-KEEP:]:
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(row, dict):
                rows.append(row)
        self.samples = rows

    def add(self, row: dict) -> None:
        self.samples.append(row)
        if len(self.samples) > KEEP:
            self.samples = self.samples[-KEEP:]
        with (self.path / "samples.jsonl").open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(row, separators=(",", ":")) + "\n")

    def sample_once(self, now: float | None = None) -> int:
        """One pass of the lane. Returns how many prints landed. A miss is a miss."""
        ts = time.time() if now is None else now
        ids = [mint for _symbol, mint in LANES]
        left = jupiter(ids)
        wrote = 0
        self.candidates = []
        for symbol, mint in LANES:
            px = left.get(mint)
            if px:
                self.add({"ts": ts, "symbol": symbol, "mint": mint, "px": px, "src": "jupiter"})
                wrote += 1
            other = dexscreener(mint)
            right = {"ts": ts, "symbol": symbol, "mint": mint, "px": other, "src": "dexscreener"} if other else None
            leg = {"ts": ts, "symbol": symbol, "mint": mint, "px": px, "src": "jupiter"} if px else None
            if other:
                self.add({"ts": ts, "symbol": symbol, "mint": mint, "px": other, "src": "dexscreener"})
                wrote += 1
            idea = propose(leg, right, ts)
            if idea and idea["act"] == "propose":
                self.candidates.append(idea)
            elif idea and idea["stale"]:
                self.candidates.append(idea)
        self.last_error = "" if wrote else "No public price came back on this pass."
        return wrote

    def health(self, now: float | None = None) -> dict:
        ts = time.time() if now is None else now
        newest = max((row["ts"] for row in self.samples if isinstance(row.get("ts"), (int, float))), default=None)
        age = None if newest is None else round(ts - float(newest), 1)
        bars = candles_from(self.samples)
        return {
            "ok": newest is not None and (age or 0) < 180,
            "signs": False,
            "feeChanged": False,
            "fee": FEE_NOTE,
            "sampleAgeSec": age,
            "samples": len(self.samples),
            "candles": len(bars),
            "candidates": self.candidates,
            "volume": None,
            "volumeWhy": "The public price has no traded size, so a candle has no volume.",
            "error": self.last_error,
        }

    def bars(self, symbol: str) -> list[dict]:
        want = symbol.upper()
        return [row for row in candles_from(self.samples) if row["symbol"] == want][-120:]
