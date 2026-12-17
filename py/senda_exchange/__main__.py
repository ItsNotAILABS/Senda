"""Usage: PYTHONPATH=py python -m senda_exchange TENANT < signed-packet.json"""
import argparse
import json
import sys
from . import verify_exchange

def main():
    parser = argparse.ArgumentParser(description="Verify a signed SXP agreement offline; never execute.")
    parser.add_argument("tenant")
    parser.add_argument("--buyer")
    parser.add_argument("--provider")
    opts = parser.parse_args()
    raw = sys.stdin.buffer.read(8193)
    if len(raw) > 8192:
        parser.error("SXP_PACKET_TOO_LARGE")
    try:
        result = verify_exchange(json.loads(raw), tenant=opts.tenant, buyer=opts.buyer, provider=opts.provider)
    except (ValueError, KeyError, TypeError):
        parser.exit(1, "SXP verification failed\n")
    print(json.dumps(result, indent=2))

if __name__ == "__main__":
    main()
