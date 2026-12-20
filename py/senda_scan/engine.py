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
    {"id": "token.transfers", "group": "token", "ready": False, "reads": "A mint's full transfer list is an index. This node does not keep one."},
    {"id": "token.price", "group": "token", "ready": False, "reads": "No pool is priced on this node yet."},
    {"id": "token.markets", "group": "token", "ready": False, "reads": "Pools are not indexed here yet."},
    {"id": "token.trending", "group": "token", "ready": False, "reads": "Trending needs a full-chain index. This node does not keep one."},
    {"id": "account.detail", "group": "account", "ready": True, "reads": "getAccountInfo and getBalance"},
    {"id": "account.portfolio", "group": "account", "ready": True, "reads": "getBalance and both token programs"},
    {"id": "account.transactions", "group": "account", "ready": True, "reads": "getSignaturesForAddress"},
    {"id": "account.transfers", "group": "account", "ready": True, "reads": "Recent signatures, then the token balance change on each."},
    {"id": "account.defi", "group": "account", "ready": True, "reads": "A recent signature with a token in and a token out."},
    {"id": "account.stake", "group": "account", "ready": False, "reads": "Stake accounts are not decoded here yet."},
    {"id": "transaction.detail", "group": "transaction", "ready": True, "reads": "getTransaction"},
    {"id": "transaction.actions", "group": "transaction", "ready": True, "reads": "Token balance changes for the signer."},
    {"id": "transaction.fees", "group": "transaction", "ready": True, "reads": "The fee on the signature, in SOL."},
    {"id": "market.list", "group": "market", "ready": False, "reads": "Markets are not indexed here yet."},
    {"id": "market.volume", "group": "market", "ready": False, "reads": "Volume is not indexed here yet."},
    {"id": "nft.activities", "group": "nft", "ready": False, "reads": "NFT activity is not decoded here yet."},
    {"id": "nft.collections", "group": "nft", "ready": False, "reads": "NFT collections are not indexed here yet."},
    {"id": "program.list", "group": "program", "ready": False, "reads": "Programs are not listed here yet."},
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
    print(json.dumps({"ok": False, "error": "That SendaScan op does not exist."}))
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
