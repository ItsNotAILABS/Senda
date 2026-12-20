"""Which chain reads exist, and what a parsed transaction did. No explorer."""

import json
import sys

USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
SOL = "So11111111111111111111111111111111111111112"

SERVICES = [
    {"id": "chain.info", "group": "chain", "ready": True, "reads": "getSlot, getEpochInfo, getSupply"},
    {"id": "block.latest", "group": "block", "ready": True, "reads": "getSlot"},
    {"id": "block.detail", "group": "block", "ready": True, "reads": "getBlock signatures only"},
    {"id": "block.transactions", "group": "block", "ready": True, "reads": "getBlock signatures only"},
    {"id": "token.meta", "group": "token", "ready": True, "reads": "mint account and the Metaplex metadata account"},
    {"id": "token.holders", "group": "token", "ready": True, "reads": "getTokenLargestAccounts and getTokenSupply. Largest only, not every holder."},
    {"id": "token.transfers", "group": "token", "ready": True, "reads": "Recent signatures that named this mint. Not the full history."},
    {"id": "token.price", "group": "token", "ready": True, "reads": "The tape already pulled from Jupiter. Price, 24h change, and 24h volume."},
    {"id": "token.markets", "group": "token", "ready": True, "reads": "Jupiter pools for this mint. Depth and 24h volume."},
    {"id": "token.trending", "group": "token", "ready": True, "reads": "The tape, ranked by 24h volume."},
    {"id": "account.detail", "group": "account", "ready": True, "reads": "getAccountInfo and getBalance"},
    {"id": "account.portfolio", "group": "account", "ready": True, "reads": "getBalance and both token programs"},
    {"id": "account.transactions", "group": "account", "ready": True, "reads": "getSignaturesForAddress"},
    {"id": "account.transfers", "group": "account", "ready": True, "reads": "Recent signatures, then the token balance change on each."},
    {"id": "account.defi", "group": "account", "ready": True, "reads": "A recent signature with a token in and a token out."},
    {"id": "account.stake", "group": "account", "ready": True, "reads": "Liquid stake in the wallet, and native stake accounts when the node allows the read."},
    {"id": "transaction.detail", "group": "transaction", "ready": True, "reads": "getTransaction"},
    {"id": "transaction.actions", "group": "transaction", "ready": True, "reads": "Token balance changes for the signer."},
    {"id": "transaction.fees", "group": "transaction", "ready": True, "reads": "The fee on the signature, in SOL."},
    {"id": "market.list", "group": "market", "ready": True, "reads": "The tape, ranked by pool depth."},
    {"id": "market.volume", "group": "market", "ready": True, "reads": "24h buy plus sell already on the tape. One mint, or the whole tape."},
    {"id": "nft.activities", "group": "nft", "ready": True, "reads": "Magic Eden listings for a collection this desk already reads."},
    {"id": "nft.collections", "group": "nft", "ready": True, "reads": "Magic Eden floors for the collections this desk already reads."},
    {"id": "program.list", "group": "program", "ready": True, "reads": "Programs this desk already calls. The registry. Not a new list."},
]


def find(service: str):
    for row in SERVICES:
        if row["id"] == service:
            return row
    return None


def gate(service: str):
    row = find(service)
    if not row:
        return {"ok": False, "error": "That SendaScan read does not exist."}
    return {"ok": True, "source": "chain", **row}


def catalog():
    return {"name": "SendaScan", "source": "chain", "services": SERVICES}


def _ui(amount):
    if not isinstance(amount, dict):
        return 0.0
    if isinstance(amount.get("uiAmount"), (int, float)):
        return float(amount["uiAmount"])
    if amount.get("uiAmountString"):
        try:
            return float(amount["uiAmountString"])
        except ValueError:
            return 0.0
    if amount.get("amount") and isinstance(amount.get("decimals"), int):
        return int(amount["amount"]) / (10 ** amount["decimals"])
    return 0.0


def classify(tx, owner=""):
    meta = (tx or {}).get("meta") or {}
    keys = (((tx or {}).get("transaction") or {}).get("message") or {}).get("accountKeys") or []
    signer = owner
    if not signer:
        for key in keys:
            if isinstance(key, dict) and key.get("signer"):
                signer = key.get("pubkey") or ""
                break
        if not signer and keys:
            signer = keys[0] if isinstance(keys[0], str) else (keys[0].get("pubkey") or "")
    pre, post = {}, {}
    for row in meta.get("preTokenBalances") or []:
        if row.get("owner") == signer and row.get("mint"):
            pre[row["mint"]] = pre.get(row["mint"], 0.0) + _ui(row.get("uiTokenAmount"))
    for row in meta.get("postTokenBalances") or []:
        if row.get("owner") == signer and row.get("mint"):
            post[row["mint"]] = post.get(row["mint"], 0.0) + _ui(row.get("uiTokenAmount"))
    legs = []
    for mint in set(pre) | set(post):
        delta = post.get(mint, 0.0) - pre.get(mint, 0.0)
        if abs(delta) > 1e-9:
            legs.append({"mint": mint, "delta": delta})
    came = [leg for leg in legs if leg["delta"] > 0 and leg["mint"] != SOL]
    left = [leg for leg in legs if leg["delta"] < 0]
    kind = "swap" if came and left else "transfer" if legs else "other"
    received = next((leg["mint"] for leg in came if leg["mint"] != USDC), came[0]["mint"] if came else "")
    return {
        "feeSol": (meta.get("fee") or 0) / 1e9,
        "legs": legs,
        "kind": kind,
        "receivedMint": received,
    }


LST = {
    "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn": "JitoSOL",
    "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v": "JupSOL",
    "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So": "mSOL",
    "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm": "INF",
    "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1": "bSOL",
    "he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A": "hSOL",
}


def _num(value):
    try:
        n = float(value)
    except (TypeError, ValueError):
        return 0.0
    return n if n == n else 0.0


def _row(raw):
    if not isinstance(raw, dict):
        return None
    mint = raw.get("id") or raw.get("mint") or ""
    symbol = raw.get("symbol") or ""
    if not mint or not symbol:
        return None
    return {
        "mint": mint,
        "symbol": symbol,
        "name": raw.get("name") or symbol,
        "price": _num(raw.get("price") if raw.get("price") is not None else raw.get("usdPrice")),
        "change": raw.get("change"),
        "volume": _num(raw.get("volume")),
        "liquidity": _num(raw.get("liquidity")),
        "holders": int(_num(raw.get("holders") or raw.get("holderCount"))),
        "mcap": _num(raw.get("mcap")),
    }


def rank(rows, service, mint=""):
    clean = [row for row in (_row(raw) for raw in rows or []) if row]
    if service == "token.price":
        hit = next((row for row in clean if row["mint"] == mint), None)
        if not hit or not hit["price"]:
            return {"ok": True, "ready": True, "source": "tape", "mint": mint, "price": None, "note": "This mint is not on the tape that was just pulled."}
        return {"ok": True, "ready": True, "source": "tape", "mint": mint, "symbol": hit["symbol"], "price": hit["price"], "change": hit["change"], "volume": hit["volume"]}
    if service == "market.volume" and mint:
        hit = next((row for row in clean if row["mint"] == mint), None)
        return {"ok": True, "ready": True, "source": "tape", "mint": mint, "volume": hit["volume"] if hit else None, "note": "24h buy plus sell on the tape."}
    if service == "market.volume":
        return {"ok": True, "ready": True, "source": "tape", "volume": sum(row["volume"] for row in clean), "names": len(clean)}
    key = "liquidity" if service == "market.list" else "volume"
    top = sorted(clean, key=lambda row: row[key], reverse=True)[:20]
    return {"ok": True, "ready": True, "source": "tape", "rows": top}


def pools(body, mint):
    raw = body if isinstance(body, dict) else {}
    rows = []
    for pool in raw.get("pools") or []:
        if not isinstance(pool, dict) or not pool.get("id"):
            continue
        rows.append({
            "id": pool.get("id"),
            "dex": pool.get("dex") or "",
            "liquidity": _num(pool.get("liquidity")),
            "volume": _num(pool.get("volume24h")),
        })
    rows.sort(key=lambda row: row["liquidity"], reverse=True)
    return {"ok": True, "ready": True, "source": "jupiter-pools", "mint": mint, "markets": rows[:8]}


def nft_collections(books):
    rows = []
    for book in books or []:
        body = book.get("body") if isinstance(book, dict) else None
        if not isinstance(body, dict):
            continue
        floor = _num(body.get("floorPrice"))
        if floor > 1000:
            floor = floor / 1_000_000_000
        if floor <= 0:
            continue
        rows.append({
            "symbol": book.get("name") or "",
            "floor": floor,
            "listed": int(_num(body.get("listedCount"))),
            "week": _num(body.get("volume7d")) / 1_000_000_000 if _num(body.get("volume7d")) > 1000 else _num(body.get("volume7d")),
        })
    rows.sort(key=lambda row: row["week"], reverse=True)
    return {"ok": True, "ready": True, "source": "magic-eden", "collections": rows}


def nft_activity(body):
    rows = []
    if isinstance(body, list):
        for row in body:
            if not isinstance(row, dict) or not row.get("tokenMint"):
                continue
            price = _num(row.get("price"))
            if price <= 0:
                continue
            rows.append({"mint": row.get("tokenMint"), "price": price, "seller": row.get("seller") or ""})
    return {"ok": True, "ready": True, "source": "magic-eden", "listings": rows[:8]}


def stake(tokens, native):
    held = []
    for row in tokens or []:
        if not isinstance(row, dict):
            continue
        symbol = LST.get(row.get("mint") or "")
        if symbol and _num(row.get("amount")) > 0:
            held.append({"mint": row["mint"], "symbol": symbol, "amount": _num(row["amount"])})
    return {"ok": True, "ready": True, "source": "chain", "liquid": held, "native": native or [], "note": "Liquid stake is a token this wallet holds. Native stake is a stake account when the node returned one."}


def main():
    raw = sys.stdin.read() or "{}"
    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        print(json.dumps({"ok": False, "error": "The body was not JSON."}))
        return 1
    op = body.get("op") or "catalog"
    if op == "catalog":
        print(json.dumps(catalog()))
        return 0
    if op == "gate":
        print(json.dumps(gate(str(body.get("service") or ""))))
        return 0
    if op == "classify":
        print(json.dumps({"ok": True, **classify(body.get("tx"), str(body.get("owner") or ""))}))
        return 0
    if op == "rank":
        print(json.dumps(rank(body.get("rows"), str(body.get("service") or ""), str(body.get("mint") or ""))))
        return 0
    if op == "pools":
        print(json.dumps(pools(body.get("body"), str(body.get("mint") or ""))))
        return 0
    if op == "nft-collections":
        print(json.dumps(nft_collections(body.get("books"))))
        return 0
    if op == "nft-activity":
        print(json.dumps(nft_activity(body.get("body"))))
        return 0
    if op == "stake":
        print(json.dumps(stake(body.get("tokens"), body.get("native"))))
        return 0
    print(json.dumps({"ok": False, "error": "That SendaScan op does not exist."}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
