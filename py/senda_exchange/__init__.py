"""Independent Python SXP v1 verifier for AI runtimes. No signing or network access."""
import hashlib
import json
import math
import re
import time

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

VERSION = "senda.service-exchange.v1"
NETWORK = "solana-mainnet"
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
DAY = 86400000
FIELDS = {
    "offer": ("tenant", "nonce", "buyer", "provider", "recipient", "service",
              "artifactSha256", "inputSha256", "priceCents", "issuedAt", "acceptBy", "deliverBy"),
    "acceptance": ("offerId", "acceptedAt"),
    "delivery": ("acceptanceId", "outputSha256", "evidenceSha256", "deliveredAt"),
    "decision": ("deliveryId", "decision", "decidedAt"),
}


def fail(code):
    raise ValueError(code)


def exact(value, fields):
    if type(value) is not dict or set(value) != set(fields):
        fail("SXP_INVALID_FIELDS")
    return value


def identifier(value):
    return type(value) is str and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,127}", value) is not None


def sha(value):
    return type(value) is str and re.fullmatch(r"[a-f0-9]{64}", value) is not None


def integer(value, low, high=2**53 - 1):
    return (type(value) in (int, float) and (type(value) is int or math.isfinite(value) and value.is_integer())
            and low <= value <= high)


def encode58(raw):
    number = int.from_bytes(raw, "big")
    encoded = ""
    while number:
        number, rem = divmod(number, 58)
        encoded = ALPHABET[rem] + encoded
    return "1" * (len(raw) - len(raw.lstrip(b"\x00"))) + encoded


def decode58(value, size):
    if type(value) is not str or not 1 <= len(value) <= 128:
        fail("SXP_INVALID_KEY_OR_SIGNATURE")
    number = 0
    for char in value:
        i = ALPHABET.find(char)
        if i < 0:
            fail("SXP_INVALID_KEY_OR_SIGNATURE")
        number = number * 58 + i
    raw = b"\x00" * (len(value) - len(value.lstrip("1"))) + number.to_bytes((number.bit_length()+7)//8, "big")
    if len(raw) != size or encode58(raw) != value:
        fail("SXP_INVALID_KEY_OR_SIGNATURE")
    return raw


def validate(phase, value):
    if phase not in FIELDS:
        fail("SXP_UNKNOWN_PHASE")
    v = exact(value, FIELDS[phase])
    if phase == "offer":
        if not (identifier(v["tenant"]) and sha(v["nonce"]) and identifier(v["service"])
                and sha(v["artifactSha256"]) and sha(v["inputSha256"])
                and integer(v["priceCents"], 0, 1000000)
                and all(integer(v[k], 1) for k in ("issuedAt", "acceptBy", "deliverBy"))
                and 0 < v["acceptBy"] - v["issuedAt"] <= 7*DAY
                and 0 < v["deliverBy"] - v["acceptBy"] <= 30*DAY):
            fail("SXP_INVALID_OFFER")
        for k in ("buyer", "provider", "recipient"):
            decode58(v[k], 32)
        if v["buyer"] == v["provider"]:
            fail("SXP_SELF_AGREEMENT")
    elif phase == "acceptance":
        if not (sha(v["offerId"]) and integer(v["acceptedAt"], 1)):
            fail("SXP_INVALID_ACCEPTANCE")
    elif phase == "delivery":
        if not (all(sha(v[k]) for k in ("acceptanceId", "outputSha256", "evidenceSha256"))
                and integer(v["deliveredAt"], 1)):
            fail("SXP_INVALID_DELIVERY")
    elif not (sha(v["deliveryId"]) and v["decision"] in ("accepted", "disputed")
              and integer(v["decidedAt"], 1)):
        fail("SXP_INVALID_DECISION")
    return v


def wire(items):
    return json.dumps(items, separators=(",", ":"), ensure_ascii=True).encode("utf-8")


def signing_bytes(phase, message):
    v = validate(phase, message)
    return wire([VERSION, phase, NETWORK, USDC, *(int(v[k]) if type(v[k]) is float else v[k] for k in FIELDS[phase])])


def artifact_sha256(raw):
    if not isinstance(raw, bytes):
        fail("SXP_BYTES_REQUIRED")
    return hashlib.sha256(raw).hexdigest()


def check_artifact(raw, expected):
    if not sha(expected):
        fail("SXP_INVALID_ARTIFACT_DIGEST")
    return artifact_sha256(raw) == expected


def payment_reference(offer_id):
    if not sha(offer_id):
        fail("SXP_INVALID_OFFER_ID")
    return encode58(hashlib.sha256(wire([VERSION, "payment-reference", NETWORK, offer_id])).digest())


def checked(phase, envelope, key):
    e = exact(envelope, ("message", "signature"))
    raw = signing_bytes(phase, e["message"])
    try:
        Ed25519PublicKey.from_public_bytes(decode58(key, 32)).verify(decode58(e["signature"], 64), raw)
    except InvalidSignature:
        fail("SXP_BAD_SIGNATURE")
    return e["message"], artifact_sha256(raw)


def verify_exchange(packet, *, tenant, buyer=None, provider=None, now=None):
    """Return the same evidence contract as JS. Self-signed times are not trusted timestamps."""
    now = time.time_ns() // 1000000 if now is None else now
    if not identifier(tenant) or not integer(now, 1):
        fail("SXP_CONTEXT_REQUIRED")
    p = exact(packet, ("offer", "acceptance", "delivery", "decision"))
    if p["offer"] is None:
        fail("SXP_OFFER_REQUIRED")
    offer = validate("offer", exact(p["offer"], ("message", "signature"))["message"])
    if offer["tenant"] != tenant or (buyer is not None and buyer != offer["buyer"]) or (provider is not None and provider != offer["provider"]):
        fail("SXP_CONTEXT_MISMATCH")
    if offer["issuedAt"] > now:
        fail("SXP_FUTURE_TIMESTAMP")
    _, oid = checked("offer", p["offer"], offer["provider"])
    aid = did = rid = output = evidence = None
    stage = "offer-expired" if now > offer["acceptBy"] else "offer-open"
    if p["acceptance"] is not None:
        a, aid = checked("acceptance", p["acceptance"], offer["buyer"])
        if a["offerId"] != oid or not offer["issuedAt"] <= a["acceptedAt"] <= min(offer["acceptBy"], now):
            fail("SXP_ACCEPTANCE_LINK_OR_TIME")
        stage = "delivery-deadline-passed" if now > offer["deliverBy"] else "agreement-signed"
        if p["delivery"] is not None:
            d, did = checked("delivery", p["delivery"], offer["provider"])
            if d["acceptanceId"] != aid or not a["acceptedAt"] <= d["deliveredAt"] <= min(offer["deliverBy"], now):
                fail("SXP_DELIVERY_LINK_OR_TIME")
            output, evidence = d["outputSha256"], d["evidenceSha256"]
            stage = "provider-delivery-attested"
            if p["decision"] is not None:
                r, rid = checked("decision", p["decision"], offer["buyer"])
                if r["deliveryId"] != did or not d["deliveredAt"] <= r["decidedAt"] <= now:
                    fail("SXP_DECISION_LINK_OR_TIME")
                stage = "client-accepted" if r["decision"] == "accepted" else "client-disputed"
        elif p["decision"] is not None:
            fail("SXP_MISSING_DELIVERY")
    elif p["delivery"] is not None or p["decision"] is not None:
        fail("SXP_MISSING_ACCEPTANCE")
    return {
        "schema": VERSION, "stage": stage, "tenant": tenant, "offerId": oid,
        "acceptanceId": aid, "deliveryId": did, "decisionId": rid,
        "principals": {"buyer": offer["buyer"], "provider": offer["provider"]},
        "commitments": {"service": offer["service"], "artifactSha256": offer["artifactSha256"],
                        "inputSha256": offer["inputSha256"], "outputSha256": output, "evidenceSha256": evidence},
        "payment": {"network": NETWORK, "mint": USDC, "recipient": offer["recipient"],
                    "cents": int(offer["priceCents"]), "reference": payment_reference(oid) if offer["priceCents"] else None,
                    "status": "not-verified" if offer["priceCents"] else "not-required"},
        "signaturesVerified": True, "identityVerified": False, "workloadVerified": False,
        "paymentVerified": False, "transferTermsMatched": False, "executionAuthority": False,
        "financialExecution": False,
    }
