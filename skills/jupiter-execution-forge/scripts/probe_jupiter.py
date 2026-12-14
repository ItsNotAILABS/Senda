#!/usr/bin/env python3
"""Read-only Jupiter/Solana codebase audit hints (not proof of live execution)."""
import json
import pathlib
import re
import sys
PATTERNS = {
  "jupiter_order": ["swap/v2/order", "api.jup.ag"],
  "jupiter_execute": ["swap/v2/execute", "signedTransaction"],
  "wallet_signing": ["signTransaction", "signAndSendTransaction"],
  "solana_confirmation": ["getSignatureStatuses", "getTransaction"],
  "idempotency": ["ON CONFLICT", "requestId", "UNIQUE"],
  "quote_guards": ["slippageBps", "minimumOut", "priceImpact"]
}
def scan(path):
  root = pathlib.Path(path).resolve()
  if not root.is_dir():
    raise ValueError("Repository directory does not exist")
  found = {k: [] for k in PATTERNS}
  for ext in ("*.ts", "*.tsx", "*.mjs", "*.js", "*.sql"):
    for file in root.rglob(ext):
      if any(x in file.parts for x in (".git", "node_modules", "build", "dist", ".next")):
        continue
      try:
        data = file.read_text(encoding="utf8", errors="ignore")
      except OSError:
        continue
      for key, words in PATTERNS.items():
        if any(re.search(re.escape(word), data, re.I) for word in words):
          found[key].append(str(file.relative_to(root)))
  return {"repository": str(root), "status": "INSPECTION_ONLY", "findings": {
    k: sorted(set(v))[:50] for k, v in found.items()
  }}
if __name__ == "__main__":
  if len(sys.argv) != 2:
    raise SystemExit("Usage: probe_jupiter.py REPOSITORY_PATH")
  print(json.dumps(scan(sys.argv[1]), indent=2))
